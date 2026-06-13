from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
from typing import Any, Callable, Dict, List, Mapping, Optional

try:
    from labels import (
        classify_category,
        cleanse_labels,
        expand_labels,
        get_category_definition,
        norm,
        pick_top_label,
        supported_category_codes,
    )
except ImportError:  # pragma: no cover
    from .labels import (  # type: ignore
        classify_category,
        cleanse_labels,
        expand_labels,
        get_category_definition,
        norm,
        pick_top_label,
        supported_category_codes,
    )

# load local env file if present so GOOGLE_APPLICATION_CREDENTIALS is available.
try:  # pragma: no cover
    from dotenv import load_dotenv  # type: ignore

    repo_root = Path(__file__).resolve().parent
    mgmt_env = repo_root / "management" / ".env"
    if mgmt_env.exists():
        load_dotenv(dotenv_path=mgmt_env)
    else:
        load_dotenv()
except Exception:
    pass


# deterministic fallback: always checked before calling vision.
# keyed by image_id, where image_id is derived from the image filename stem.
DEMO_PREDICTIONS: Dict[str, Dict[str, Any]] = {}

STABLE_CONTRACT_VERSION = "vision-stable-v1"
SERVICE_ACCOUNT_REQUIRED_KEYS = (
    "type",
    "project_id",
    "private_key_id",
    "private_key",
    "client_email",
    "client_id",
    "auth_uri",
    "token_uri",
    "auth_provider_x509_cert_url",
    "client_x509_cert_url",
)


def _candidate_google_credential_paths(raw_path: str) -> list[Path]:
    expanded = Path(raw_path).expanduser()
    candidates = [expanded]

    parts = expanded.parts
    if os.name != "nt" and len(parts) >= 4 and parts[0] == "/" and parts[1] == "Users":
        user_name = parts[2]
        linux_home_variant = Path("/home") / user_name
        if len(parts) > 3:
            linux_home_variant = linux_home_variant.joinpath(*parts[3:])
        candidates.append(linux_home_variant)

    deduped: list[Path] = []
    for candidate in candidates:
        if candidate not in deduped:
            deduped.append(candidate)
    return deduped


#
# label/category logic lives in `labels.py`.
#


class VisionLabel:
    def __init__(self, description: str, score: float):
        self.description = description
        self.score = score


def _image_id_from_path(image_path: str) -> str:
    return Path(image_path).stem


def _read_image_bytes(image_path: str) -> bytes:
    p = Path(image_path)
    if not p.exists():
        raise FileNotFoundError(f"Image not found: {image_path}")
    return p.read_bytes()


def _get_vision_client():
    cred_path = resolve_google_application_credentials_path()
    validate_google_application_credentials(str(cred_path))
    os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = str(cred_path)

    try:
        from google.cloud import vision  # type: ignore
    except Exception as e:  # pragma: no cover
        raise ImportError(
            "google-cloud-vision is required. Install with: pip install -r requirements.txt"
        ) from e

    return vision.ImageAnnotatorClient(), vision


def resolve_google_application_credentials_path(
    credential_path: str | os.PathLike[str] | None = None,
) -> Path:
    raw_path = str(credential_path).strip() if credential_path else ""
    if not raw_path:
        raw_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if not raw_path:
        raise RuntimeError(
            "GOOGLE_APPLICATION_CREDENTIALS is not set. "
            "Put it in .env (or export it) pointing to your service account JSON."
        )

    candidates = _candidate_google_credential_paths(raw_path)
    for candidate in candidates:
        if candidate.exists():
            return candidate

    resolved = candidates[0]
    if not resolved.exists():
        raise RuntimeError(
            "GOOGLE_APPLICATION_CREDENTIALS points to a missing file: "
            f"{resolved}"
        )
    return resolved


def _load_service_account_credentials(credential_path: Path):
    try:
        from google.oauth2 import service_account  # type: ignore
    except Exception as e:  # pragma: no cover
        raise ImportError(
            "google-cloud-vision/google-auth is required. "
            "Install with: pip install -r requirements.txt"
        ) from e

    return service_account.Credentials.from_service_account_file(str(credential_path))


def validate_google_application_credentials(
    credential_path: str | os.PathLike[str] | None = None,
) -> Dict[str, Any]:
    resolved = resolve_google_application_credentials_path(credential_path)
    try:
        payload = json.loads(resolved.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise RuntimeError(
            f"GOOGLE_APPLICATION_CREDENTIALS is not valid JSON: {resolved}"
        ) from e

    missing_keys = [
        key for key in SERVICE_ACCOUNT_REQUIRED_KEYS if key not in payload
    ]
    if payload.get("type") != "service_account":
        raise RuntimeError(
            "GOOGLE_APPLICATION_CREDENTIALS must point to a service-account JSON file."
        )
    if missing_keys:
        raise RuntimeError(
            "GOOGLE_APPLICATION_CREDENTIALS is missing required service-account fields: "
            + ", ".join(missing_keys)
        )

    try:
        credentials = _load_service_account_credentials(resolved)
    except Exception as e:
        raise RuntimeError(
            "GOOGLE_APPLICATION_CREDENTIALS could not be loaded by google-auth."
        ) from e

    return {
        "credential_path": str(resolved),
        "credential_type": "service_account",
        "project_id_present": bool(
            payload.get("project_id") or getattr(credentials, "project_id", None)
        ),
        "service_account_email_present": bool(
            payload.get("client_email")
            or getattr(credentials, "service_account_email", None)
        ),
        "compatible_with_google_vision": True,
    }


def label_detection(image_path: str, *, max_results: int = 10) -> List[VisionLabel]:
    client, vision = _get_vision_client()
    image_bytes = _read_image_bytes(image_path)
    image = vision.Image(content=image_bytes)
    resp = client.label_detection(image=image, max_results=max_results)

    labels: List[VisionLabel] = []
    for ann in getattr(resp, "label_annotations", []) or []:
        desc = (getattr(ann, "description", "") or "").strip()
        score = float(getattr(ann, "score", 0.0) or 0.0)
        if desc:
            labels.append(VisionLabel(description=desc, score=score))

    labels.sort(key=lambda l: l.score, reverse=True)
    return labels


def object_localization(image_path: str, *, max_results: int = 10) -> List[VisionLabel]:
    """
    Fallback signal when label_detection returns empty.
    Uses Vision's localized object annotations.
    """
    client, vision = _get_vision_client()
    image_bytes = _read_image_bytes(image_path)
    image = vision.Image(content=image_bytes)
    resp = client.object_localization(image=image)

    objs: List[VisionLabel] = []
    for ann in getattr(resp, "localized_object_annotations", []) or []:
        name = (getattr(ann, "name", "") or "").strip()
        score = float(getattr(ann, "score", 0.0) or 0.0)
        if name:
            objs.append(VisionLabel(description=name, score=score))

    objs.sort(key=lambda o: o.score, reverse=True)
    return objs[: max_results or 10]


def text_detection(image_path: str) -> str:
    client, vision = _get_vision_client()
    image_bytes = _read_image_bytes(image_path)
    image = vision.Image(content=image_bytes)
    resp = client.text_detection(image=image)

    annotations = getattr(resp, "text_annotations", []) or []
    if not annotations:
        return ""

    full_text = (getattr(annotations[0], "description", "") or "").strip()
    return full_text


def _normalize_string(value: Any) -> str:
    return " ".join(str(value or "").split()).strip()


def _normalize_label(value: Any) -> str:
    return norm(_normalize_string(value))


def _normalize_label_list(values: Any) -> List[str]:
    if values is None:
        return []
    if isinstance(values, str):
        values = [values]

    out: List[str] = []
    seen = set()
    for value in values:
        label = _normalize_label(value)
        if not label or label in seen:
            continue
        seen.add(label)
        out.append(label)
    return out


def _normalize_runner_labels(values: Any) -> List[str]:
    if values is None:
        return []
    if isinstance(values, str):
        values = [values]

    out: List[str] = []
    seen = set()
    for value in values:
        label = _normalize_string(value)
        if not label or label in seen:
            continue
        seen.add(label)
        out.append(label)
    return out


def _coerce_confidence(value: Any) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def normalize_run_vision_output(
    image_path: str, raw_output: Mapping[str, Any]
) -> Dict[str, Any]:
    """
    Stable adapter surface on top of `run_vision()`.

    This normalizes legacy/demo payloads into an explicit contract so tests and
    downstream callers do not have to infer what `labels` means.
    """
    payload = dict(raw_output or {})
    image_id = _image_id_from_path(image_path)

    runner_labels = _normalize_runner_labels(
        payload.get("raw_labels") or payload.get("labels") or []
    )
    normalized_labels = _normalize_label_list(
        payload.get("normalized_labels") or runner_labels
    )
    expanded_labels = _normalize_label_list(
        payload.get("expanded_labels") or expand_labels(normalized_labels)
    )
    matched_labels = _normalize_label_list(
        payload.get("matched_labels") or cleanse_labels(expanded_labels)
    )

    raw_top_label = _normalize_label(
        payload.get("raw_top_label")
        or payload.get("top_label")
        or (runner_labels[0] if runner_labels else "")
    )
    candidate_labels = matched_labels or expanded_labels or normalized_labels
    top_label = pick_top_label(raw_top_label, candidate_labels)

    category_code = _normalize_string(payload.get("category_code")).upper()
    if category_code not in set(supported_category_codes()):
        category_code = classify_category(
            top_label, matched_labels or expanded_labels or normalized_labels
        )
    category = get_category_definition(category_code)

    selected_labels = _normalize_label_list(
        payload.get("labels") or expanded_labels or normalized_labels
    )
    selected_source = _normalize_string(payload.get("label_source")).lower()
    if selected_source not in {"raw", "expanded", "normalized"}:
        if expanded_labels != normalized_labels and selected_labels == expanded_labels:
            selected_source = "expanded"
        elif selected_labels == normalized_labels:
            selected_source = "raw"
        else:
            selected_source = "normalized"

    return {
        "contract_version": STABLE_CONTRACT_VERSION,
        "image_path": str(image_path),
        "image_id": image_id,
        "raw_top_label": raw_top_label,
        "top_label": top_label,
        "confidence": _coerce_confidence(payload.get("confidence")),
        "detected_text": _normalize_string(payload.get("detected_text")),
        "runner_labels": runner_labels,
        "normalized_labels": normalized_labels,
        "expanded_labels": expanded_labels,
        "matched_labels": matched_labels,
        "selected_labels": selected_labels,
        "selected_labels_source": selected_source,
        "category_code": category.code,
        "category_name": category.name,
        "category_description": category.description,
        "category_keywords": list(category.keywords),
    }


VisionRunner = Callable[[str], Mapping[str, Any]]


def classify_image(
    image_path: str, *, runner: VisionRunner | None = None
) -> Dict[str, Any]:
    """
    Stable, normalized entrypoint for vision classification results.

    The runner is injectable so standard tests can stay offline and deterministic.
    """
    active_runner = runner or run_vision
    return normalize_run_vision_output(image_path, active_runner(image_path))


def run_vision(image_path: str) -> Dict[str, Any]:
    """
    Raw-ish Vision surface.

    Uses:
      - label_detection() -> object labels
      - text_detection() -> brand text

    Returns:
      {
        "raw_top_label": "Denim",
        "top_label": "jacket",
        "confidence": 0.92,
        "raw_labels": ["Denim"],
        "normalized_labels": ["denim"],
        "expanded_labels": ["denim", "jeans"],
        "matched_labels": ["denim", "jeans"],
        "labels": ["jacket", "outerwear"],
        "label_source": "expanded",
        "detected_text": "THE NORTH FACE"
        "category_code": "C",
      }

    Stable consumers should prefer `classify_image()`.
    """
    image_id = _image_id_from_path(image_path)
    if image_id in DEMO_PREDICTIONS:
        return DEMO_PREDICTIONS[image_id]

    objects: Optional[List[VisionLabel]] = None
    labels = label_detection(image_path)
    # if vision labels come back empty, try objects as a fallback signal.
    if not labels:
        objects = object_localization(image_path)
        labels = objects

    raw_top_label = (labels[0].description or "").strip() if labels else ""
    confidence = labels[0].score if labels else 0.0

    # pass 1: classify from raw labels (no expansions).
    raw_label_list = [
        (l.description or "").strip() for l in labels if (l.description or "").strip()
    ]
    normalized_labels = _normalize_label_list(raw_label_list)
    raw_match_labels = cleanse_labels(normalized_labels)
    normalized_top_label = _normalize_label(raw_top_label)
    top_label = pick_top_label(normalized_top_label, raw_match_labels)
    category_code = classify_category(top_label, raw_match_labels)
    expanded_labels = list(normalized_labels)
    matched_labels = list(raw_match_labels)
    label_source = "raw"

    # expand/augment only when the initial result is neither clothes (C) nor linens (L).
    if category_code not in {"C", "L"}:
        # add object-localization signal even if we already had label_detection output.
        if objects is None:
            try:
                objects = object_localization(image_path)
            except Exception:
                objects = []

        combined = raw_label_list + [o.description for o in objects]
        expanded_labels = expand_labels(combined)
        matched_labels = cleanse_labels(expanded_labels)
        top_label = pick_top_label(normalized_top_label, matched_labels)
        category_code = classify_category(top_label, matched_labels)
        labels_out = expanded_labels
        label_source = "expanded"
    else:
        labels_out = normalized_labels

    detected_text = text_detection(image_path)

    return {
        "raw_top_label": raw_top_label,
        "top_label": top_label,
        "confidence": float(confidence),
        "raw_labels": raw_label_list,
        "normalized_labels": normalized_labels,
        "expanded_labels": expanded_labels,
        "matched_labels": matched_labels,
        # return raw labels unless initial category was M (then return expanded).
        "labels": labels_out,
        "label_source": label_source,
        "detected_text": detected_text,
        "category_code": category_code,
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Validate Google Vision credentials or run an optional live smoke image."
    )
    parser.add_argument(
        "--validate-credentials",
        action="store_true",
        help="Validate GOOGLE_APPLICATION_CREDENTIALS without printing secret contents.",
    )
    parser.add_argument(
        "--smoke-image",
        help="Optional local image path for a live Vision smoke run through classify_image().",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.validate_credentials:
        print(json.dumps(validate_google_application_credentials(), indent=2))

    if args.smoke_image:
        print(json.dumps(classify_image(args.smoke_image), indent=2))

    if args.validate_credentials or args.smoke_image:
        return 0

    parser.error("choose --validate-credentials or --smoke-image")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
