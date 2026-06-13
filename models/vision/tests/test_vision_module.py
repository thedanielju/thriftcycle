from __future__ import annotations

import json
import os
from pathlib import Path
from types import SimpleNamespace

import intake_adapter
import pytest
import vision_module


def write_test_image(path: Path) -> Path:
    path.write_bytes(b"fake-image-bytes")
    return path


def test_run_vision_uses_demo_predictions_without_cloud_credentials(tmp_path: Path) -> None:
    image_path = write_test_image(tmp_path / "demo-jacket.png")
    expected = {
        "top_label": "jacket",
        "confidence": 0.91,
        "labels": ["jacket", "outerwear"],
        "detected_text": "THE NORTH FACE",
        "category_code": "C",
    }
    vision_module.DEMO_PREDICTIONS[image_path.stem] = expected

    try:
        assert vision_module.run_vision(str(image_path)) == expected
    finally:
        vision_module.DEMO_PREDICTIONS.pop(image_path.stem, None)


def test_run_vision_falls_back_to_object_localization(monkeypatch, tmp_path: Path) -> None:
    image_path = write_test_image(tmp_path / "fallback-book.png")

    monkeypatch.setattr(vision_module, "label_detection", lambda *_args, **_kwargs: [])
    monkeypatch.setattr(
        vision_module,
        "object_localization",
        lambda *_args, **_kwargs: [
            vision_module.VisionLabel(description="Novel", score=0.83),
            vision_module.VisionLabel(description="Magazine", score=0.61),
        ],
    )
    monkeypatch.setattr(vision_module, "text_detection", lambda *_args, **_kwargs: "")

    payload = vision_module.run_vision(str(image_path))

    assert payload["top_label"] == "novel"
    assert payload["category_code"] == "B"
    assert payload["labels"] == ["novel", "magazine", "book"]
    assert payload["detected_text"] == ""


def test_validate_google_application_credentials_uses_local_service_account_path(
    monkeypatch, tmp_path: Path
) -> None:
    credential_path = tmp_path / "service-account.json"
    credential_path.write_text(
        json.dumps(
            {
                "type": "service_account",
                "project_id": "demo-project",
                "private_key_id": "key-id",
                "private_key": "placeholder-test-private-key",
                "client_email": "service@example.com",
                "client_id": "client-id",
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token",
                "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
                "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/service%40example.com",
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("GOOGLE_APPLICATION_CREDENTIALS", str(credential_path))
    monkeypatch.setattr(
        vision_module,
        "_load_service_account_credentials",
        lambda path: SimpleNamespace(
            project_id="demo-project",
            service_account_email="service@example.com",
        ),
    )

    payload = vision_module.validate_google_application_credentials()

    assert payload == {
        "credential_path": str(credential_path),
        "credential_type": "service_account",
        "project_id_present": True,
        "service_account_email_present": True,
        "compatible_with_google_vision": True,
    }


def test_vision_module_cli_validates_credentials_without_printing_secrets(
    monkeypatch, capsys
) -> None:
    monkeypatch.setattr(
        vision_module,
        "validate_google_application_credentials",
        lambda *_args, **_kwargs: {
            "credential_path": "/tmp/service-account.json",
            "credential_type": "service_account",
            "project_id_present": True,
            "service_account_email_present": True,
            "compatible_with_google_vision": True,
        },
    )

    exit_code = vision_module.main(["--validate-credentials"])

    assert exit_code == 0
    assert json.loads(capsys.readouterr().out) == {
        "credential_path": "/tmp/service-account.json",
        "credential_type": "service_account",
        "project_id_present": True,
        "service_account_email_present": True,
        "compatible_with_google_vision": True,
    }


def test_intake_adapter_normalizes_vision_output(monkeypatch, tmp_path: Path) -> None:
    image_path = write_test_image(tmp_path / "adapter-shoes.png")

    monkeypatch.setattr(
        intake_adapter,
        "classify_image",
        lambda *_args, **_kwargs: {
            "top_label": "Sneaker",
            "confidence": 0.88,
            "selected_labels": ["Sneaker", "shoe", "shoe"],
            "detected_text": "NIKE",
            "category_code": "S",
            "category_name": "Shoes",
        },
    )

    payload = intake_adapter.classify_image_to_record(
        image_path,
        prediction_id="pred-001",
        run_id="run-001",
        created_at="2026-04-18T15:42:00Z",
    )

    assert payload == {
        "prediction_id": "pred-001",
        "image_id": "adapter-shoes",
        "fine_class": "sneaker",
        "category_code": "S",
        "category_label": "Shoes",
        "confidence": 0.88,
        "brand_signal": "NIKE",
        "detected_text": "NIKE",
        "labels": ["sneaker", "shoe"],
        "missing_information": [
            "condition_assessment",
            "route_policy_review",
            "price_channel_prediction",
        ],
        "model_version": intake_adapter.MODEL_VERSION,
        "run_id": "run-001",
        "created_at": "2026-04-18T15:42:00Z",
    }


def test_intake_adapter_cli_writes_output(monkeypatch, tmp_path: Path, capsys) -> None:
    image_path = write_test_image(tmp_path / "cli-towel.png")
    output_path = tmp_path / "classification.json"

    monkeypatch.setattr(
        intake_adapter,
        "classify_image_to_record",
        lambda *_args, **_kwargs: {
            "prediction_id": "pred-cli",
            "image_id": image_path.stem,
            "fine_class": "towel",
            "category_code": "L",
            "category_label": "Linens",
            "confidence": 0.77,
            "brand_signal": "",
            "detected_text": "",
            "labels": ["towel"],
            "missing_information": ["condition_assessment"],
            "model_version": intake_adapter.MODEL_VERSION,
            "run_id": "run-cli",
            "created_at": "2026-04-18T15:42:00Z",
        },
    )

    exit_code = intake_adapter.main([str(image_path), "--output", str(output_path)])

    assert exit_code == 0
    written = json.loads(output_path.read_text(encoding="utf-8"))
    assert written["image_id"] == image_path.stem
    assert json.loads(capsys.readouterr().out)["prediction_id"] == "pred-cli"


def test_live_google_vision_smoke() -> None:
    if os.environ.get("VISION_RUN_LIVE") != "1":
        pytest.skip(
            "Set VISION_RUN_LIVE=1 to enable the optional live Google Vision smoke test."
        )

    image_path = os.environ.get("VISION_LIVE_TEST_IMAGE", "").strip()
    if not image_path:
        raise AssertionError(
            "VISION_LIVE_TEST_IMAGE must be set when VISION_RUN_LIVE=1"
        )

    validation = vision_module.validate_google_application_credentials()
    payload = vision_module.classify_image(image_path)

    assert validation["compatible_with_google_vision"] is True
    assert payload["contract_version"] == vision_module.STABLE_CONTRACT_VERSION
    assert payload["image_id"] == Path(image_path).stem
