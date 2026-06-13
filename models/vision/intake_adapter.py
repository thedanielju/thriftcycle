from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from vision_module import classify_image


MODEL_VERSION = "vision-adapter-v1"

CATEGORY_LABELS = {
    "B": "Books",
    "S": "Shoes",
    "C": "Cloth",
    "M": "Miscellaneous",
    "L": "Linens",
    "E": "Electrical",
    "EXT": "Extension",
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def make_run_id(prefix: str) -> str:
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    return f"{prefix}-{timestamp}-{uuid4().hex[:8]}"


def _normalize_labels(raw_labels: Any) -> list[str]:
    labels: list[str] = []
    for label in raw_labels or []:
        value = str(label).strip().lower()
        if value and value not in labels:
            labels.append(value)
    return labels


def classify_image_to_record(
    image_path: str | Path,
    *,
    prediction_id: str | None = None,
    run_id: str | None = None,
    created_at: str | None = None,
) -> dict[str, Any]:
    path = Path(image_path)
    raw = classify_image(str(path))
    image_id = path.stem
    fine_class = str(raw.get("top_label", "")).strip().lower() or "unknown"
    category_code = str(raw.get("category_code", "M")).strip().upper() or "M"
    detected_text = str(raw.get("detected_text", "")).strip()
    # we walk the label keys from most to least refined so a record always carries the
    # best available labels even when the upstream contract omits the preferred field.
    labels = _normalize_labels(
        raw.get("selected_labels")
        or raw.get("matched_labels")
        or raw.get("expanded_labels")
        or raw.get("runner_labels")
    )
    confidence = round(float(raw.get("confidence", 0.0) or 0.0), 4)

    return {
        "prediction_id": prediction_id or f"vision-prediction-{image_id}",
        "image_id": image_id,
        "fine_class": fine_class,
        "category_code": category_code,
        "category_label": str(
            raw.get("category_name", CATEGORY_LABELS.get(category_code, CATEGORY_LABELS["M"]))
        ),
        "confidence": confidence,
        "brand_signal": detected_text,
        "detected_text": detected_text,
        "labels": labels,
        # we declare what this stage cannot answer so downstream layers know exactly which
        # fields they still own rather than assuming the vision record is complete.
        "missing_information": [
            "condition_assessment",
            "route_policy_review",
            "price_channel_prediction",
        ],
        "model_version": MODEL_VERSION,
        "run_id": run_id or make_run_id("vision"),
        "created_at": created_at or utc_now_iso(),
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Normalize Vision output into a stable classification record."
    )
    parser.add_argument("image_path", help="Path to the image that should be classified.")
    parser.add_argument("--output", help="Optional path to write the normalized JSON payload.")
    parser.add_argument("--prediction-id", help="Optional explicit prediction identifier.")
    parser.add_argument("--run-id", help="Optional explicit run identifier.")
    parser.add_argument("--created-at", help="Optional explicit ISO-8601 timestamp.")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    payload = classify_image_to_record(
        args.image_path,
        prediction_id=args.prediction_id,
        run_id=args.run_id,
        created_at=args.created_at,
    )
    text = json.dumps(payload, indent=2)
    if args.output:
        output_path = Path(args.output)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(text + "\n", encoding="utf-8")
    print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
