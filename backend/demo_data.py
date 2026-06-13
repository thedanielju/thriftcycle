from __future__ import annotations

from dataclasses import dataclass
# lru_cache avoids re-reading and re-parsing the json manifest on every
# request.  the manifest is read-once at module load for the lookup dicts
# and cached for the build function.
from functools import lru_cache
import json
from pathlib import Path
from typing import Any

from backend.schemas import (
    CATEGORY_LABELS,
    DEFAULT_LOCATION_ID,
    DEFAULT_RDC_NUMBER,
    DEMO_REFERENCE_TIMESTAMP,
    DemoItem,
    GaylordRecord,
    IntakePredictionRecord,
    PriceChannelPredictionRecord,
)


REPO_ROOT = Path(__file__).resolve().parents[1]
DEMO_DATASET_MANIFEST_PATH = (
    REPO_ROOT / "datasets" / "manifest" / "open_license_demo_dataset.json"
)
# demo assets are materialized jpegs served as static files so the frontend can
# render product images without hitting the classification pipeline.
DEMO_ASSET_DIR = REPO_ROOT / "datasets" / "materialized" / "demo-assets"
INTAKE_MODEL_VERSION = "intake-v0.3.2"
PRICE_CHANNEL_MODEL_VERSION = "pricing-v0.2.1"


# demobundleseed groups the three records that always travel together for a
# single demo product: the public item metadata, the intake prediction, and
# the price channel prediction.  bundling them avoids partial lookups and
# keeps the seeded demo data internally consistent.
@dataclass(frozen=True)
class DemoBundleSeed:
    demo_item: DemoItem
    intake: IntakePredictionRecord
    price_channel: PriceChannelPredictionRecord


def _round_currency(value: float) -> float:
    return round(value * 100) / 100


def _make_intake(
    *,
    item_id: str,
    image_id: str,
    fine_class: str,
    category_code: str,
    condition: str,
    route_hint: str,
    confidence: float,
    missing_information: list[str] | None = None,
) -> IntakePredictionRecord:
    return IntakePredictionRecord(
        prediction_id=f"intake-prediction-{item_id}",
        item_id=item_id,
        image_id=image_id,
        fine_class=fine_class,
        category_code=category_code,
        category_label=CATEGORY_LABELS[category_code],
        condition=condition,
        route_hint=route_hint,
        confidence=confidence,
        missing_information=missing_information or [],
        model_version=INTAKE_MODEL_VERSION,
        # a fixed run id for all demo items means the model run log shows one
        # batch instead of one entry per item.
        run_id="intake-demo-run-2026-04-18",
        created_at=DEMO_REFERENCE_TIMESTAMP,
    )


def _make_price_channel(
    *,
    item_id: str,
    recommended_route: str,
    recommended_price: float,
    price_low: float,
    price_high: float,
    expected_sell_through: float,
    expected_margin_rate: float,
    confidence: float,
    explanation: str,
) -> PriceChannelPredictionRecord:
    # margin dollars and channel cost are derived from the price and margin
    # rate so they stay internally consistent without the manifest needing to
    # specify every intermediate value.
    expected_margin_dollars = _round_currency(recommended_price * expected_margin_rate)
    channel_cost_estimate = _round_currency(max(recommended_price - expected_margin_dollars, 0.0))

    return PriceChannelPredictionRecord(
        prediction_id=f"price-channel-prediction-{item_id}",
        item_id=item_id,
        recommended_route=recommended_route,
        recommended_price=recommended_price,
        price_low=price_low,
        price_high=price_high,
        expected_sell_through=expected_sell_through,
        expected_margin_dollars=expected_margin_dollars,
        expected_margin_rate=expected_margin_rate,
        channel_cost_estimate=channel_cost_estimate,
        expected_net_revenue=_round_currency(expected_margin_dollars * expected_sell_through),
        confidence=confidence,
        explanation=explanation,
        model_version=PRICE_CHANNEL_MODEL_VERSION,
        run_id="pricing-demo-run-2026-04-18",
        created_at=DEMO_REFERENCE_TIMESTAMP,
    )


@lru_cache(maxsize=1)
def _load_manifest() -> dict[str, Any]:
    with DEMO_DATASET_MANIFEST_PATH.open("r", encoding="utf-8") as handle:
        manifest = json.load(handle)

    # a version guard catches accidental manifest format changes before they
    # silently produce malformed demo data.
    if manifest.get("manifest_version") != 1:
        raise RuntimeError(
            f"Unsupported demo dataset manifest version at {DEMO_DATASET_MANIFEST_PATH}."
        )
    return manifest


def build_demo_bundles() -> list[DemoBundleSeed]:
    manifest = _load_manifest()
    bundles: list[DemoBundleSeed] = []

    for entry in manifest["items"]:
        demo_item = DemoItem(**entry["demo_item"])
        intake = _make_intake(**entry["intake"])
        price_channel = _make_price_channel(**entry["price_channel"])
        bundles.append(
            DemoBundleSeed(
                demo_item=demo_item,
                intake=intake,
                price_channel=price_channel,
            )
        )

    return bundles


# module-level constants are computed once at import time.  the lookup dicts
# enable o(1) access to demo bundles by image_id or item_id.
DEMO_BUNDLES = build_demo_bundles()
DEMO_BUNDLE_BY_IMAGE_ID = {bundle.demo_item.image_id: bundle for bundle in DEMO_BUNDLES}
DEMO_BUNDLE_BY_ITEM_ID = {bundle.intake.item_id: bundle for bundle in DEMO_BUNDLES}

# default gaylords represent the starting state of the processing floor at
# the demo location.  each one tracks a single category so floor staff can
# see which categories are filling up fastest.
DEFAULT_GAYLORDS = [
    GaylordRecord(
        gaylord_id="GL-20260418-014-C-001",
        rdc_number=DEFAULT_RDC_NUMBER,
        location_id=DEFAULT_LOCATION_ID,
        category_code="C",
        category_label=CATEGORY_LABELS["C"],
        date_opened="2026-04-18",
        fullness_percent=82,
        status="open",
        qr_payload="THRIFTCYCLE|GAYLORD|GL-20260418-014-C-001|GGW-DC-01|C",
        created_at=DEMO_REFERENCE_TIMESTAMP,
        updated_at=DEMO_REFERENCE_TIMESTAMP,
    ),
    GaylordRecord(
        gaylord_id="GL-20260418-014-B-001",
        rdc_number=DEFAULT_RDC_NUMBER,
        location_id=DEFAULT_LOCATION_ID,
        category_code="B",
        category_label=CATEGORY_LABELS["B"],
        date_opened="2026-04-18",
        fullness_percent=45,
        status="open",
        qr_payload="THRIFTCYCLE|GAYLORD|GL-20260418-014-B-001|GGW-DC-01|B",
        created_at=DEMO_REFERENCE_TIMESTAMP,
        updated_at=DEMO_REFERENCE_TIMESTAMP,
    ),
    GaylordRecord(
        gaylord_id="GL-20260418-014-S-001",
        rdc_number=DEFAULT_RDC_NUMBER,
        location_id=DEFAULT_LOCATION_ID,
        category_code="S",
        category_label=CATEGORY_LABELS["S"],
        date_opened="2026-04-18",
        fullness_percent=67,
        status="open",
        qr_payload="THRIFTCYCLE|GAYLORD|GL-20260418-014-S-001|GGW-DC-01|S",
        created_at=DEMO_REFERENCE_TIMESTAMP,
        updated_at=DEMO_REFERENCE_TIMESTAMP,
    ),
    GaylordRecord(
        gaylord_id="GL-20260418-014-E-001",
        rdc_number=DEFAULT_RDC_NUMBER,
        location_id=DEFAULT_LOCATION_ID,
        category_code="E",
        category_label=CATEGORY_LABELS["E"],
        date_opened="2026-04-18",
        fullness_percent=30,
        status="open",
        qr_payload="THRIFTCYCLE|GAYLORD|GL-20260418-014-E-001|GGW-DC-01|E",
        created_at=DEMO_REFERENCE_TIMESTAMP,
        updated_at=DEMO_REFERENCE_TIMESTAMP,
    ),
    GaylordRecord(
        gaylord_id="GL-20260418-014-M-001",
        rdc_number=DEFAULT_RDC_NUMBER,
        location_id=DEFAULT_LOCATION_ID,
        category_code="M",
        category_label=CATEGORY_LABELS["M"],
        date_opened="2026-04-18",
        fullness_percent=55,
        status="open",
        qr_payload="THRIFTCYCLE|GAYLORD|GL-20260418-014-M-001|GGW-DC-01|M",
        created_at=DEMO_REFERENCE_TIMESTAMP,
        updated_at=DEMO_REFERENCE_TIMESTAMP,
    ),
]
