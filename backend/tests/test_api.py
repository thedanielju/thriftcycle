from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import backend.services as services_module
from fastapi.testclient import TestClient

from backend.config import BackendSettings
from backend.main import create_app


_TEST_API_KEY = "test-api-key"
_TODAY = datetime.now(timezone.utc).date()
# fixed timestamps let the test assert on today-vs-yesterday counts without
# depending on the exact moment the test runs.
_TODAY_NOON = f"{_TODAY.isoformat()}T12:00:00Z"
_YESTERDAY_NOON = f"{(_TODAY - timedelta(days=1)).isoformat()}T12:00:00Z"


# build_test_settings creates an isolated in-memory app per test so tests
# cannot pollute each other's data.  each call gets a unique db name.
def build_test_settings() -> BackendSettings:
    # the public test suite uses an in-memory repository so contributors can
    # verify api behavior without a mongodb atlas account or local database.
    return BackendSettings(
        mongodb_uri="memory://test",
        mongodb_db_name=f"thriftcycle_api_test_{uuid4().hex[:8]}",
        mongodb_app_name="thriftcycle-tests",
        cors_origins=("http://localhost:5173",),
        backend_api_key=_TEST_API_KEY,
        seed_demo_data=True,
        capture_storage_dir=f"/tmp/thriftcycle-captures-{uuid4().hex[:8]}",
    )


def _find_demo_item(demo_items: list[dict[str, object]], image_id: str) -> dict[str, object]:
    return next(item for item in demo_items if item["image_id"] == image_id)


# _classify is a helper that posts to the intake endpoint and asserts 200.
def _classify(client: TestClient, image_id: str) -> dict[str, object]:
    response = client.post("/intake/classify", json={"image_id": image_id})
    assert response.status_code == 200
    return response.json()


def _predict_price_channel(
    client: TestClient,
    intake_payload: dict[str, object],
    *,
    brand_signal: str | None = None,
) -> dict[str, object]:
    response = client.post(
        "/price-channel/predict",
        json={
            "item_id": intake_payload["item_id"],
            "fine_class": intake_payload["fine_class"],
            "category_code": intake_payload["category_code"],
            "condition": intake_payload["condition"],
            "route_hint": intake_payload["route_hint"],
            "brand_signal": brand_signal if brand_signal is not None else intake_payload.get("brand_signal"),
        },
    )
    assert response.status_code == 200
    return response.json()


# _create_processed_item is the main integration test helper.  it chains
# classify -> predict price -> create processed item so each test only
# specifies the parameters it cares about.
def _create_processed_item(
    client: TestClient,
    demo_items: list[dict[str, object]],
    *,
    image_id: str,
    intake_payload: dict[str, object] | None = None,
    price_payload: dict[str, object] | None = None,
    override_route: str | None = None,
    staff_override_reason: str | None = None,
    accepted_by: str = "test-operator",
    station_id: str = "station-01",
    timestamp: str = _TODAY_NOON,
):
    intake_payload = intake_payload or _classify(client, image_id)
    price_payload = price_payload or _predict_price_channel(client, intake_payload)
    payload = {
        "demo_item": _find_demo_item(demo_items, image_id),
        "intake": intake_payload,
        "price_channel": price_payload,
        "accepted_by": accepted_by,
        "location_id": "GGW-DC-01",
        "rdc_number": "014",
        "station_id": station_id,
        "timestamp": timestamp,
    }
    if override_route is not None:
        payload["override_route"] = override_route
    if staff_override_reason is not None:
        payload["staff_override_reason"] = staff_override_reason
    return client.post("/processed-items", json=payload)


# the main backend flow test exercises the entire pipeline end-to-end:
# seed data -> classify -> price channel -> rules -> processed item ->
# dashboard metrics -> gaylord bump.
def test_backend_flow_against_mongodb() -> None:
    app = create_app(build_test_settings())

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        health = client.get("/healthz")
        assert health.status_code == 200
        assert health.json()["ok"] is True

        demo_items = client.get("/demo-items")
        assert demo_items.status_code == 200
        demo_payload = demo_items.json()
        assert len(demo_payload) == 16
        assert demo_payload[0]["image_id"] == "demo-01"
        assert all(item["image_url"].startswith("/demo-assets/") for item in demo_payload)
        assert all("placehold.co" not in item["image_url"] for item in demo_payload)

        intake = client.post("/intake/classify", json={"image_id": "demo-01"})
        assert intake.status_code == 200
        intake_payload = intake.json()
        assert intake_payload["item_id"] == "item-demo-01"
        assert intake_payload["prediction_id"]
        assert intake_payload["run_id"]

        price = client.post(
            "/price-channel/predict",
            json={
                "item_id": intake_payload["item_id"],
                "fine_class": intake_payload["fine_class"],
                "category_code": intake_payload["category_code"],
                "condition": intake_payload["condition"],
                "route_hint": intake_payload["route_hint"],
                "brand_signal": "Patagonia",
            },
        )
        assert price.status_code == 200
        price_payload = price.json()
        assert price_payload["recommended_route"] == "ecommerce_candidate"
        assert price_payload["expected_margin_dollars"] > 0
        assert price_payload["channel_cost_estimate"] >= 0

        rules = client.post(
            "/rules/evaluate",
            json={
                "intake": intake_payload,
                "price_channel": price_payload,
            },
        )
        assert rules.status_code == 200
        rules_payload = rules.json()
        assert rules_payload["final_route"] == "ecommerce_candidate"
        assert rules_payload["rules_result_id"]
        assert rules_payload["tag"]["tag_id"] == "TAG-item-demo-01"
        assert rules_payload["tag"]["staff_override_allowed"] is True

        created = _create_processed_item(
            client,
            demo_payload,
            image_id="demo-01",
            intake_payload=intake_payload,
            price_payload=price_payload,
        )
        assert created.status_code == 200
        created_payload = created.json()
        assert created_payload["item_id"] == intake_payload["item_id"]
        assert created_payload["intake_prediction_id"] == intake_payload["prediction_id"]
        assert created_payload["price_channel_prediction_id"] == price_payload["prediction_id"]
        assert created_payload["rules_result_id"] == created_payload["rules_result_snapshot"]["rules_result_id"]
        assert created_payload["barcode_payload"]
        assert created_payload["category_code"] == "C"
        assert created_payload["accepted_by"] == "test-operator"
        assert created_payload["station_id"] == "station-01"
        assert created_payload["ecommerce_handoff"]["status"] == "pending_review"
        assert created_payload["ecommerce_handoff"]["draft_title"] == "Patagonia winter jacket"
        assert created_payload["ecommerce_handoff"]["draft_category"] == "Cloth"
        assert "Human review required before any online listing." in created_payload["ecommerce_handoff"]["condition_note"]

        prior_day = _create_processed_item(
            client,
            demo_payload,
            image_id="demo-02",
            timestamp=_YESTERDAY_NOON,
        )
        assert prior_day.status_code == 200

        duplicate = client.post(
            "/processed-items",
            json={
                "demo_item": next(item for item in demo_payload if item["image_id"] == "demo-01"),
                "intake": intake_payload,
                "price_channel": price_payload,
            },
        )
        assert duplicate.status_code == 409

        dashboard = client.get("/dashboard-metrics")
        assert dashboard.status_code == 200
        dashboard_payload = dashboard.json()
        assert dashboard_payload["items_processed_today"] == 1
        assert dashboard_payload["expected_net_revenue_today"] > 0
        assert dashboard_payload["route_breakdown"]["ecommerce_candidate"] == 1
        assert dashboard_payload["recent_items"][0]["item_id"] == intake_payload["item_id"]
        assert "sales_floor" not in dashboard_payload["route_breakdown"]

        gaylords = client.get("/gaylords")
        assert gaylords.status_code == 200
        gaylord_payload = gaylords.json()
        cloth = next(gaylord for gaylord in gaylord_payload if gaylord["category_code"] == "C")
        assert cloth["fullness_percent"] == 88

        created_gaylord = client.post(
            "/gaylords",
            json={
                "gaylord_id": "GL-20260419-014-C-002",
                "rdc_number": "014",
                "location_id": "GGW-DC-01",
                "category_code": "C",
                "date_opened": "2026-04-19",
                "fullness_percent": 22,
            },
        )
        assert created_gaylord.status_code == 200
        assert created_gaylord.json()["status"] == "open"

        updated_gaylord = client.patch(
            "/gaylords/GL-20260419-014-C-002",
            json={"fullness_percent": 100},
        )
        assert updated_gaylord.status_code == 200
        assert updated_gaylord.json()["status"] == "full"


# this test verifies that accepted_by and station_id are required fields.
# the frontend must always send them so every processed item has attribution.
def test_processed_item_requires_station_attribution() -> None:
    app = create_app(build_test_settings())

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        demo_payload = client.get("/demo-items").json()
        intake_payload = _classify(client, "demo-02")
        price_payload = _predict_price_channel(client, intake_payload)

        response = client.post(
            "/processed-items",
            json={
                "demo_item": _find_demo_item(demo_payload, "demo-02"),
                "intake": intake_payload,
                "price_channel": price_payload,
                "accepted_by": "  ",
                "station_id": None,
                "location_id": "GGW-DC-01",
                "rdc_number": "014",
                "timestamp": "2026-04-19T12:00:00Z",
            },
        )

        assert response.status_code == 422
        assert response.json()["detail"] == "accepted_by is required."

        station_response = client.post(
            "/processed-items",
            json={
                "demo_item": _find_demo_item(demo_payload, "demo-02"),
                "intake": intake_payload,
                "price_channel": price_payload,
                "accepted_by": "test-operator",
                "station_id": " ",
                "location_id": "GGW-DC-01",
                "rdc_number": "014",
                "timestamp": "2026-04-19T12:00:00Z",
            },
        )

        assert station_response.status_code == 422
        assert station_response.json()["detail"] == "station_id is required."


# override_route requires a reason so the dashboard can later audit why routes
# were changed away from the model recommendation.
def test_processed_item_requires_override_reason_for_route_change() -> None:
    app = create_app(build_test_settings())

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        demo_payload = client.get("/demo-items").json()

        response = _create_processed_item(
            client,
            demo_payload,
            image_id="demo-01",
            override_route="sales_floor",
        )

        assert response.status_code == 422
        assert response.json()["detail"] == (
            "staff_override_reason is required when override_route changes the accepted route."
        )


# this test monkeypatches the vision adapter with a fake that returns stable
# predictions.  it verifies the full capture -> classify -> price pipeline
# works for live iphone uploads.
def test_capture_session_upload_and_live_classification(monkeypatch) -> None:
    app = create_app(build_test_settings())

    def fake_vision_classify(
        image_path: str,
        *,
        prediction_id: str | None = None,
        run_id: str | None = None,
        created_at: str | None = None,
    ) -> dict[str, object]:
        assert image_path.endswith(".jpg")
        return {
            "prediction_id": prediction_id or "vision-prediction-fake",
            "image_id": "ignored-by-service",
            "fine_class": "running shoes",
            "category_code": "S",
            "category_label": "Shoes",
            "confidence": 0.87,
            "brand_signal": "Nike",
            "detected_text": "Nike",
            "labels": ["running shoe", "sneaker"],
            "missing_information": [
                "condition_assessment",
                "route_policy_review",
                "price_channel_prediction",
            ],
            "model_version": "vision-test-double-v1",
            "run_id": run_id or "vision-run-fake",
            "created_at": created_at or "2026-04-19T12:00:00Z",
        }

    monkeypatch.setattr(
        services_module,
        "vision_classify_image_to_record",
        fake_vision_classify,
    )

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        created = client.post(
            "/capture-sessions",
            json={
                "station_id": "station-01",
                "created_by": "test-operator",
            },
        )
        assert created.status_code == 200
        session_payload = created.json()
        parsed = urlparse(session_payload["connect_url"])
        session_token = parse_qs(parsed.query)["token"][0]

        connected = client.post(
            f"/capture-sessions/{session_payload['session_id']}/connect",
            json={
                "session_token": session_token,
                "device_label": "Test iPhone",
            },
        )
        assert connected.status_code == 200
        assert connected.json()["status"] == "connected"
        assert connected.json()["device_label"] == "Test iPhone"

        preview = client.post(
            f"/capture-sessions/{session_payload['session_id']}/images",
            data={
                "session_token": session_token,
                "mode": "preview",
                "source": "camera",
                "width": "720",
                "height": "720",
            },
            files={
                "image": ("preview.jpg", b"preview-image-bytes", "image/jpeg"),
            },
        )
        assert preview.status_code == 200
        preview_payload = preview.json()
        assert preview_payload["mode"] == "preview"

        capture = client.post(
            f"/capture-sessions/{session_payload['session_id']}/images",
            data={
                "session_token": session_token,
                "mode": "capture",
                "source": "camera",
                "width": "1024",
                "height": "1024",
            },
            files={
                "image": ("capture.jpg", b"capture-image-bytes", "image/jpeg"),
            },
        )
        assert capture.status_code == 200
        capture_payload = capture.json()
        assert capture_payload["mode"] == "capture"

        refreshed = client.get(f"/capture-sessions/{session_payload['session_id']}")
        assert refreshed.status_code == 200
        refreshed_payload = refreshed.json()
        assert refreshed_payload["latest_preview"]["image_id"] == preview_payload["image_id"]
        assert refreshed_payload["latest_capture"]["image_id"] == capture_payload["image_id"]
        assert refreshed_payload["recent_captures"][0]["image_id"] == capture_payload["image_id"]

        image_response = client.get(capture_payload["image_url"])
        assert image_response.status_code == 200
        assert image_response.headers["content-type"] == "image/jpeg"
        assert image_response.content == b"capture-image-bytes"

        intake = client.post(
            "/intake/classify",
            json={
                "image_id": capture_payload["image_id"],
                "condition_override": "fair",
            },
        )
        assert intake.status_code == 200
        intake_payload = intake.json()
        assert intake_payload["image_id"] == capture_payload["image_id"]
        assert intake_payload["category_code"] == "S"
        assert intake_payload["fine_class"] == "running shoes"
        assert intake_payload["condition"] == "fair"
        assert intake_payload["route_hint"] == "sales_floor"
        assert intake_payload["brand_signal"] == "Nike"
        assert intake_payload["missing_information"] == []
        assert intake_payload["labels"] == ["running shoe", "sneaker"]

        price_payload = _predict_price_channel(client, intake_payload)
        assert price_payload["recommended_price"] > 0
        assert price_payload["expected_margin_dollars"] > 0
        assert price_payload["price_low"] <= price_payload["recommended_price"]
        assert price_payload["recommended_price"] <= price_payload["price_high"]


# without a condition override, the service should still produce a valid
# intake record with only "condition_review" in missing_information.
def test_capture_live_classification_without_override_keeps_only_condition_review(
    monkeypatch,
) -> None:
    app = create_app(build_test_settings())

    def fake_vision_classify(
        image_path: str,
        *,
        prediction_id: str | None = None,
        run_id: str | None = None,
        created_at: str | None = None,
    ) -> dict[str, object]:
        assert image_path.endswith(".jpg")
        return {
            "prediction_id": prediction_id or "vision-prediction-fake",
            "image_id": "ignored-by-service",
            "fine_class": "running shoes",
            "category_code": "S",
            "category_label": "Shoes",
            "confidence": 0.87,
            "brand_signal": "Nike",
            "detected_text": "Nike",
            "labels": ["running shoe", "sneaker"],
            "missing_information": [
                "condition_assessment",
                "route_policy_review",
                "price_channel_prediction",
            ],
            "model_version": "vision-test-double-v1",
            "run_id": run_id or "vision-run-fake",
            "created_at": created_at or "2026-04-19T12:00:00Z",
        }

    monkeypatch.setattr(
        services_module,
        "vision_classify_image_to_record",
        fake_vision_classify,
    )

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        created = client.post(
            "/capture-sessions",
            json={
                "station_id": "station-01",
                "created_by": "test-operator",
            },
        )
        assert created.status_code == 200
        session_payload = created.json()
        parsed = urlparse(session_payload["connect_url"])
        session_token = parse_qs(parsed.query)["token"][0]

        capture = client.post(
            f"/capture-sessions/{session_payload['session_id']}/images",
            data={
                "session_token": session_token,
                "mode": "capture",
                "source": "camera",
                "width": "1024",
                "height": "1024",
            },
            files={
                "image": ("capture.jpg", b"capture-image-bytes", "image/jpeg"),
            },
        )
        assert capture.status_code == 200
        capture_payload = capture.json()

        intake = client.post(
            "/intake/classify",
            json={
                "image_id": capture_payload["image_id"],
            },
        )
        assert intake.status_code == 200
        intake_payload = intake.json()
        assert intake_payload["missing_information"] == ["condition_review"]


# this test uploads an actual demo asset jpeg as a live capture and verifies
# that the perceptual fingerprint fallback matches it to the correct demo
# bundle when the vision adapter is unavailable.
def test_capture_fallback_matches_demo_asset_when_live_vision_is_unavailable(
    monkeypatch,
) -> None:
    app = create_app(build_test_settings())

    def failing_vision_classify(*args, **kwargs):
        raise RuntimeError("google vision unavailable")

    monkeypatch.setattr(
        services_module,
        "vision_classify_image_to_record",
        failing_vision_classify,
    )

    demo_asset_path = (
        Path(__file__).resolve().parents[2]
        / "datasets"
        / "materialized"
        / "demo-assets"
        / "demo-05.jpg"
    )

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        created = client.post(
            "/capture-sessions",
            json={
                "station_id": "station-01",
                "created_by": "test-operator",
            },
        )
        assert created.status_code == 200
        session_payload = created.json()
        parsed = urlparse(session_payload["connect_url"])
        session_token = parse_qs(parsed.query)["token"][0]

        capture = client.post(
            f"/capture-sessions/{session_payload['session_id']}/images",
            data={
                "session_token": session_token,
                "mode": "capture",
                "source": "file",
            },
            files={
                "image": (
                    "demo-05.jpg",
                    demo_asset_path.read_bytes(),
                    "image/jpeg",
                ),
            },
        )
        assert capture.status_code == 200
        capture_payload = capture.json()

        intake = client.post(
            "/intake/classify",
            json={
                "image_id": capture_payload["image_id"],
                "condition_override": "good",
            },
        )
        assert intake.status_code == 200
        intake_payload = intake.json()
        assert intake_payload["image_id"] == capture_payload["image_id"]
        assert intake_payload["category_code"] == "S"
        assert intake_payload["fine_class"] == "sneakers"
        assert intake_payload["brand_signal"] == "Nike"
        assert intake_payload["model_version"] == "vision-live-fallback-v1"
        assert "demo_asset_match" in intake_payload["missing_information"]

        price_payload = _predict_price_channel(client, intake_payload)
        assert price_payload["recommended_price"] != 6.0
        assert price_payload["recommended_price"] > 20.0
        assert price_payload["recommended_route"] == "ecommerce_candidate"
        assert price_payload["price_low"] <= price_payload["recommended_price"]
        assert price_payload["recommended_price"] <= price_payload["price_high"]
        assert "Local demo-asset fallback matched this capture" in price_payload["explanation"]


# trash and ecommerce_candidate are not allowed as override routes in the
# default operator flow because they represent a demotion to disposal or an
# unearned promotion to the online channel.
def test_processed_item_rejects_disallowed_override_routes() -> None:
    app = create_app(build_test_settings())

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        demo_payload = client.get("/demo-items").json()

        trash_response = _create_processed_item(
            client,
            demo_payload,
            image_id="demo-02",
            override_route="trash",
            staff_override_reason="manager_direction",
        )
        assert trash_response.status_code == 422
        assert trash_response.json()["detail"] == (
            "override_route 'trash' is not allowed in the default operator flow."
        )

        ecommerce_response = _create_processed_item(
            client,
            demo_payload,
            image_id="demo-02",
            override_route="ecommerce_candidate",
            staff_override_reason="merchandising_judgment",
        )
        assert ecommerce_response.status_code == 422
        assert ecommerce_response.json()["detail"] == (
            "Manual promotion into ecommerce_candidate is not allowed in the default operator flow."
        )


# when an item is overridden away from ecommerce_candidate, the
# ecommerce_handoff should be null because it is no longer relevant.
def test_processed_item_override_away_from_ecommerce_skips_handoff() -> None:
    app = create_app(build_test_settings())

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        demo_payload = client.get("/demo-items").json()

        response = _create_processed_item(
            client,
            demo_payload,
            image_id="demo-01",
            override_route="sales_floor",
            staff_override_reason="merchandising_judgment",
        )

        assert response.status_code == 200
        payload = response.json()
        assert payload["final_route"] == "sales_floor"
        assert payload["staff_override_route"] == "sales_floor"
        assert payload["staff_override_reason"] == "merchandising_judgment"
        assert payload["ecommerce_handoff"] is None


# the ecommerce handoff patch endpoint allows a manager to approve or
# suppress an item for the online resale queue after reviewing the draft.
def test_processed_item_ecommerce_handoff_review_patch() -> None:
    app = create_app(build_test_settings())

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        demo_payload = client.get("/demo-items").json()
        created = _create_processed_item(
            client,
            demo_payload,
            image_id="demo-05",
        )
        assert created.status_code == 200
        created_payload = created.json()

        patch_response = client.patch(
            f"/processed-items/{created_payload['item_id']}/ecommerce-handoff",
            json={
                "status": "ready_for_handoff",
                "review_note": "Reviewed for queue handoff.",
            },
        )

        assert patch_response.status_code == 200
        patched_payload = patch_response.json()
        assert patched_payload["final_route"] == "ecommerce_candidate"
        assert patched_payload["ecommerce_handoff"]["status"] == "ready_for_handoff"
        assert patched_payload["ecommerce_handoff"]["review_note"] == "Reviewed for queue handoff."
        assert patched_payload["ecommerce_handoff"]["reviewed_at"]
        assert patched_payload["ecommerce_handoff"]["updated_at"] == patched_payload["updated_at"]
