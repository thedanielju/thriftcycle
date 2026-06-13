"""Application service layer for the ThriftCycle backend.

The FastAPI routes in ``main.py`` stay thin: they validate transport-level
inputs, then delegate business decisions here.  This file owns the demo product
logic reviewers are likely to care about: seeded demo classification, live
capture fallback, price/channel normalization, deterministic rule evaluation,
processed-item persistence, Gaylord updates, and manager metrics.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from functools import lru_cache
import mimetypes
import re
import secrets
import sys
from pathlib import Path
from typing import Any

from fastapi import HTTPException, UploadFile

from backend.config import BackendSettings
from pymongo.errors import DuplicateKeyError

from backend.demo_data import (
    DEMO_ASSET_DIR,
    DEMO_BUNDLE_BY_IMAGE_ID,
    DEMO_BUNDLE_BY_ITEM_ID,
    DEMO_BUNDLES,
    PRICE_CHANNEL_MODEL_VERSION,
)
from backend.repository import ThriftCycleRepository
from backend.rules_engine import apply_rules
from backend.schemas import (
    CATEGORY_LABELS,
    CaptureImageRecord,
    CaptureImageStoredRecord,
    CaptureSessionConnectRequest,
    CaptureSessionCreateRequest,
    CaptureSessionRecord,
    CaptureSessionStoredRecord,
    CaptureSource,
    CaptureUploadMode,
    DEFAULT_LOCATION_ID,
    DEFAULT_RDC_NUMBER,
    PICKUP_PRIORITY_THRESHOLDS,
    Condition,
    DashboardMetrics,
    DemoItem,
    EcommerceHandoff,
    GaylordCreateRequest,
    GaylordFullnessUpdateRequest,
    GaylordRecord,
    IntakeClassifyRequest,
    IntakePredictionRecord,
    ModelRunRecord,
    PriceChannelPredictRequest,
    PriceChannelPredictionRecord,
    ProcessedItemCreateRequest,
    ProcessedItemEcommerceHandoffUpdateRequest,
    ProcessedItemRecord,
    Route,
    RulesEvaluateRequest,
    RulesResultRecord,
)


# the model adapters live as project-local modules, so we add their directories
# to sys.path rather than requiring a packaging step before running the backend.
REPO_ROOT = Path(__file__).resolve().parents[1]
PRICING_DIR = REPO_ROOT / "models" / "pricing"
VISION_DIR = REPO_ROOT / "models" / "vision"
for module_dir in (str(PRICING_DIR), str(VISION_DIR)):
    if module_dir not in sys.path:
        sys.path.insert(0, module_dir)

from pricing_support import make_run_id, utc_now_iso  # type: ignore  # noqa: E402
from intake_adapter import classify_image_to_record as vision_classify_image_to_record  # type: ignore  # noqa: E402
from price_channel_adapter import (  # type: ignore  # noqa: E402
    build_price_channel_prediction_record,
)


# salvage and recycling routes represent public sustainability partnerships.
# these routes contribute to the landfill diversion metric on the dashboard.
SALVAGE_OR_RECYCLING_ROUTES: set[str] = {
    "textile_salvage",
    "book_salvage",
    "electronics_recycling",
    "plastic_film_recycling",
    "glass_recycling",
    "rigid_plastic_recycling",
    "paper_recycling",
}

# non-revenue routes have zero expected gross revenue.  the dashboard
# separates them from sellable routes when computing net revenue.
NON_REVENUE_ROUTES: set[str] = {
    *SALVAGE_OR_RECYCLING_ROUTES,
    "trash",
    "reprocess",
    "special_handling",
}

# 3.2 lbs per salvage/recycling item is a rough industry estimate for the
# average weight of donated clothing or goods diverted from landfill.
DEMO_DIVERSION_LBS_PER_SALVAGE_OR_RECYCLING_ITEM = 3.2
# sellable routes are the only ones where the staff override flow can change
# between sales_floor, outlet, and ecommerce_candidate.
SELLABLE_ROUTES: set[Route] = {"sales_floor", "outlet", "ecommerce_candidate"}
# the default operator flow restricts which override routes a station worker
# can select.  this prevents accidental promotion into ecommerce or demotion
# into trash without manager involvement.
DEFAULT_FLOW_OVERRIDE_ROUTES: set[Route] = {
    *SELLABLE_ROUTES,
    "reprocess",
    "special_handling",
}
# override reason messages are human-readable and explain why the route was
# changed.  they appear in the route_explanation field of the rules result.
OVERRIDE_ROUTE_CHANGE_REASONS = {
    "missing_tag_or_info": "Staff override selected reprocess for missing tag or info.",
    "safety_or_damage_check": "Staff override selected special handling for safety or damage review.",
    "condition_mismatch": "Staff override changed the route because condition evidence did not match the recommendation.",
    "merchandising_judgment": "Staff override changed the sale route based on merchandising judgment.",
    "high_value_or_authenticity": "Staff override changed the route for high-value or authenticity review.",
    "manager_direction": "Staff override changed the route based on manager direction.",
}
# the ecommerce labor/shipping note is a fixed disclaimer that appears on every
# ecommerce handoff record so reviewers understand the hidden labor costs.
ECOMMERCE_LABOR_SHIPPING_NOTE = (
    "Online resale adds photography, listing, storage, packing, and shipping work. "
    "Review fit before handoff."
)
# accepted_by and station_id use the same regex pattern: 2-32 alphanumeric
# characters with hyphens and underscores.  this keeps operator attribution
# simple and scannable without requiring a full identity system.
ACCEPTED_BY_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$")
STATION_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$")
# 8 mb upload limit prevents a single capture from consuming excessive disk or
# network bandwidth.  heic/heif are accepted because iphones default to them.
ALLOWED_CAPTURE_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
}
CAPTURE_IMAGE_URL_PREFIX = "/captured-images/"
LIVE_CAPTURE_MODEL_VERSION = "vision-live-intake-v1"
LIVE_CAPTURE_FALLBACK_MODEL_VERSION = "vision-live-fallback-v1"
LIVE_CAPTURE_DEFAULT_CONDITION: Condition = "good"
MAX_CAPTURE_UPLOAD_BYTES = 8 * 1024 * 1024
# recent captures are capped at 8 so the session record stays small even during
# a long shift where a station might capture dozens of items.
MAX_RECENT_CAPTURES = 8


def _round_currency(value: float) -> float:
    return round(value * 100) / 100


def _round_tenths(value: float) -> float:
    return round(value * 10) / 10


def _date_prefix(timestamp: str) -> str:
    return timestamp[:10]


# _derive_route_hint maps category code and condition to a default route
# without needing a model prediction.  this is the fallback path when the
# price channel model lacks confidence and the intake route hint is used.
def _derive_route_hint(
    *,
    category_code: str,
    condition: str,
    fine_class: str,
) -> Route:
    if condition == "unsafe_unknown":
        return "special_handling"
    if condition == "damaged":
        if category_code in {"C", "L"}:
            return "textile_salvage"
        if category_code == "B":
            return "book_salvage"
        if category_code == "E":
            return "electronics_recycling"
        lowered = fine_class.lower()
        if "plastic" in lowered or "bag" in lowered or "film" in lowered:
            return "plastic_film_recycling"
        if "glass" in lowered:
            return "glass_recycling"
        if "tote" in lowered or "bin" in lowered:
            return "rigid_plastic_recycling"
        if "cardboard" in lowered or "paper" in lowered:
            return "paper_recycling"
        return "trash"

    if category_code == "E":
        return "ecommerce_candidate"
    return "sales_floor"


def _derive_recommended_route(
    *,
    category_code: str,
    condition: Condition,
    fine_class: str,
) -> Route:
    return _derive_route_hint(
        category_code=category_code,
        condition=condition,
        fine_class=fine_class,
    )


def _map_condition_to_alex(condition: str) -> str:
    return {
        "excellent": "Used-Like New",
        "good": "Used-Good",
        "fair": "Used-Fair",
        "damaged": "For Parts",
        "unsafe_unknown": "For Parts",
    }.get(condition, "Unknown")


def _route_cost(route: str) -> float:
    return {
        "ecommerce_candidate": 9.5,
        "sales_floor": 2.75,
        "outlet": 1.5,
        "textile_salvage": 0.35,
        "book_salvage": 0.35,
        "electronics_recycling": 0.5,
        "plastic_film_recycling": 0.25,
        "glass_recycling": 0.25,
        "rigid_plastic_recycling": 0.25,
        "paper_recycling": 0.2,
        "trash": 0.0,
        "reprocess": 1.0,
        "special_handling": 1.0,
    }.get(route, 2.0)


# _heuristic_price_seed generates deterministic price predictions when
# neither a seeded demo bundle nor a demo-asset match is available.  the
# base prices and multipliers are calibrated to typical goodwill retail
# price points so the demo output looks realistic.
def _heuristic_price_seed(request: PriceChannelPredictRequest) -> dict[str, Any]:
    base_prices = {
        "C": 7.5,
        "S": 12.0,
        "B": 3.0,
        "L": 4.5,
        "M": 6.0,
        "E": 18.0,
        "EXT": 5.0,
    }
    condition_multiplier = {
        "excellent": 1.2,
        "good": 1.0,
        "fair": 0.75,
        "damaged": 0.0,
        "unsafe_unknown": 0.0,
    }
    brand_bonus = 1.3 if (request.brand_signal or "").strip() else 1.0
    recommended_price = _round_currency(
        base_prices.get(request.category_code, 5.0)
        * condition_multiplier.get(request.condition, 1.0)
        * brand_bonus
    )
    expected_sell_through = {
        "excellent": 0.78,
        "good": 0.67,
        "fair": 0.55,
        "damaged": 0.0,
        "unsafe_unknown": 0.0,
    }.get(request.condition, 0.55)
    price_low = _round_currency(max(0.0, recommended_price * 0.7))
    price_high = _round_currency(recommended_price * 1.3)

    return {
        "recommended_price": recommended_price,
        "success_rate": expected_sell_through,
        "price_strategy": "deterministic-heuristic-adapter-v1",
        "pricing_curve": [
            {"price": price_low, "score": round(expected_sell_through * max(price_low, 0.01), 4)},
            {
                "price": recommended_price,
                "score": round(expected_sell_through * max(recommended_price, 0.01), 4),
            },
            {
                "price": price_high,
                "score": round(max(expected_sell_through - 0.08, 0.0) * max(price_high, 0.01), 4),
            },
        ],
    }


# _apply_route_override mutates the rules result to reflect a staff override.
# the barcode payload is rewritten so a scan at the register respects the
# overridden route instead of the original model recommendation.
def _apply_route_override(
    rules_result: RulesResultRecord,
    override_route: Route | None,
    override_reason: str | None = None,
) -> RulesResultRecord:
    if not override_route:
        return rules_result

    updated = rules_result.model_copy(deep=True)
    updated.final_route = override_route
    updated.staff_override_route = override_route
    reason_prefix = OVERRIDE_ROUTE_CHANGE_REASONS.get(override_reason or "")
    if reason_prefix:
        updated.route_explanation = f"{reason_prefix} {rules_result.route_explanation}"
    else:
        updated.route_explanation = (
            f"Staff override selected {override_route}. {rules_result.route_explanation}"
        )
    updated.tag.route = override_route
    updated.tag.barcode_payload = updated.tag.barcode_payload.rsplit("|", 1)[0] + f"|{override_route.upper()}"
    return updated


def _normalize_whitespace(value: str) -> str:
    return " ".join(value.split())


def _validate_operator_alias(value: str | None) -> str:
    alias = _normalize_whitespace(value or "")
    if not alias:
        raise HTTPException(status_code=422, detail="accepted_by is required.")
    if not ACCEPTED_BY_PATTERN.fullmatch(alias):
        raise HTTPException(
            status_code=422,
            detail="accepted_by must be 2-32 characters using letters, numbers, hyphens, or underscores.",
        )
    return alias


def _validate_station_id(value: str | None) -> str:
    station_id = _normalize_whitespace(value or "")
    if not station_id:
        raise HTTPException(status_code=422, detail="station_id is required.")
    if not STATION_ID_PATTERN.fullmatch(station_id):
        raise HTTPException(
            status_code=422,
            detail="station_id must be 2-32 characters using letters, numbers, hyphens, or underscores.",
        )
    return station_id


def _can_change_sale_route(
    *,
    rules_result: RulesResultRecord,
    intake: IntakePredictionRecord,
) -> bool:
    return (
        rules_result.final_route in SELLABLE_ROUTES
        and not rules_result.warnings
        and intake.condition != "unsafe_unknown"
    )


def _annotate_staff_override_allowed(
    *,
    rules_result: RulesResultRecord,
    intake: IntakePredictionRecord,
) -> RulesResultRecord:
    updated = rules_result.model_copy(deep=True)
    updated.tag.staff_override_allowed = _can_change_sale_route(
        rules_result=rules_result,
        intake=intake,
    )
    return updated


# _validate_override_route enforces the business rules around which overrides
# are legal in the default operator flow.  these rules prevent a station
# worker from accidentally promoting an item to ecommerce or routing a safe
# item to trash without manager escalation.
def _validate_override_route(
    *,
    rules_result: RulesResultRecord,
    intake: IntakePredictionRecord,
    override_route: Route,
) -> None:
    if override_route not in DEFAULT_FLOW_OVERRIDE_ROUTES:
        raise HTTPException(
            status_code=422,
            detail=f"override_route '{override_route}' is not allowed in the default operator flow.",
        )

    if rules_result.final_route == "special_handling":
        raise HTTPException(
            status_code=422,
            detail="Items already in special_handling cannot be rerouted in the default operator flow.",
        )

    if intake.condition == "unsafe_unknown" or rules_result.warnings:
        if override_route != "special_handling":
            raise HTTPException(
                status_code=422,
                detail="Items with safety warnings can only be escalated to special_handling.",
            )
        return

    if rules_result.final_route == "reprocess":
        if override_route != "special_handling":
            raise HTTPException(
                status_code=422,
                detail="Items in reprocess can only be escalated to special_handling in the default operator flow.",
            )
        return

    if override_route == "ecommerce_candidate" and rules_result.final_route != "ecommerce_candidate":
        raise HTTPException(
            status_code=422,
            detail="Manual promotion into ecommerce_candidate is not allowed in the default operator flow.",
        )

    if override_route in SELLABLE_ROUTES:
        if not _can_change_sale_route(rules_result=rules_result, intake=intake):
            raise HTTPException(
                status_code=422,
                detail="Sale-route changes are only allowed when the rules result is already sellable and warning-free.",
            )
        return

    if override_route == "reprocess":
        if not _can_change_sale_route(rules_result=rules_result, intake=intake):
            raise HTTPException(
                status_code=422,
                detail="reprocess is only allowed from a warning-free sellable rules result in the default operator flow.",
            )
        return

    if override_route == "special_handling":
        return


def _resolve_override(
    *,
    rules_result: RulesResultRecord,
    intake: IntakePredictionRecord,
    override_route: Route | None,
    override_reason: str | None,
    require_reason: bool,
) -> tuple[Route | None, str | None]:
    if not override_route or override_route == rules_result.final_route:
        if override_reason:
            raise HTTPException(
                status_code=422,
                detail="staff_override_reason is only allowed when override_route changes the accepted route.",
            )
        return None, None

    _validate_override_route(
        rules_result=rules_result,
        intake=intake,
        override_route=override_route,
    )
    if require_reason and not override_reason:
        raise HTTPException(
            status_code=422,
            detail="staff_override_reason is required when override_route changes the accepted route.",
        )
    return override_route, override_reason


def _condition_note(intake: IntakePredictionRecord) -> str:
    note = f"Appears {intake.condition.replace('_', ' ')} from intake image. Human review required before any online listing."
    if intake.missing_information:
        note = f"{note} Missing information: {', '.join(intake.missing_information)}."
    return note


def _build_ecommerce_handoff(
    *,
    intake: IntakePredictionRecord,
    timestamp: str,
) -> EcommerceHandoff:
    title_parts = [part for part in [intake.brand_signal, intake.fine_class] if part]
    draft_title = _normalize_whitespace(" ".join(title_parts) or intake.fine_class)
    return EcommerceHandoff(
        status="pending_review",
        draft_title=draft_title,
        draft_category=intake.category_label,
        condition_note=_condition_note(intake),
        labor_shipping_note=ECOMMERCE_LABOR_SHIPPING_NOTE,
        created_at=timestamp,
        updated_at=timestamp,
    )


def _build_rules_result(
    *,
    intake: IntakePredictionRecord,
    price_channel: PriceChannelPredictionRecord,
    production_date: str | None,
    location_id: str | None,
) -> RulesResultRecord:
    rules_result = apply_rules(
        intake,
        price_channel,
        production_date=production_date,
        location_id=location_id,
        rules_result_id=make_run_id("rules-result"),
    )
    return _annotate_staff_override_allowed(
        rules_result=rules_result,
        intake=intake,
    )


def _resolve_gaylord_status(fullness_percent: int, previous_status: str) -> str:
    if fullness_percent >= 100:
        return "full"
    if previous_status == "full":
        return "open"
    return previous_status


def _count_by_route(items: list[ProcessedItemRecord]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for item in items:
        counts[item.final_route] = counts.get(item.final_route, 0) + 1
    return counts


def _count_by_category(items: list[ProcessedItemRecord]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for item in items:
        counts[item.category_code] = counts.get(item.category_code, 0) + 1
    return counts


def _get_open_gaylords(gaylords: list[GaylordRecord]) -> list[GaylordRecord]:
    return [gaylord for gaylord in gaylords if gaylord.status == "open"]


def _pickup_priority(gaylords: list[GaylordRecord]) -> str:
    max_fullness = max((gaylord.fullness_percent for gaylord in gaylords), default=0)
    if max_fullness > PICKUP_PRIORITY_THRESHOLDS["critical"]:
        return "critical"
    if max_fullness > PICKUP_PRIORITY_THRESHOLDS["high"]:
        return "high"
    if max_fullness > PICKUP_PRIORITY_THRESHOLDS["medium"]:
        return "medium"
    return "low"


def _staffing_note(items: list[ProcessedItemRecord]) -> str:
    if not items:
        return "Monitor Product-On-Hand volume after the morning donation wave."
    category_breakdown = _count_by_category(items)
    dominant_category = max(category_breakdown, key=category_breakdown.get)
    label = CATEGORY_LABELS.get(dominant_category, "Cloth")
    return f"Add 1 production associate for {label} tomorrow"


def _is_revenue_route(route: str) -> bool:
    return route not in NON_REVENUE_ROUTES


def _expected_net_revenue_for_route(
    *,
    recommended_price: float,
    expected_sell_through: float,
    final_route: str,
) -> float:
    return _round_currency(
        max(recommended_price - _route_cost(final_route), 0.0)
        * expected_sell_through
    )


def _expected_gross_revenue(items: list[ProcessedItemRecord]) -> float:
    total = 0.0
    for item in items:
        if not _is_revenue_route(item.final_route):
            continue
        total += (
            item.price_channel_snapshot.recommended_price
            * item.price_channel_snapshot.expected_sell_through
        )
    return _round_currency(total)


def _expected_net_revenue(items: list[ProcessedItemRecord]) -> float:
    total = 0.0
    for item in items:
        if not _is_revenue_route(item.final_route):
            continue
        total += _expected_net_revenue_for_route(
            recommended_price=item.price_channel_snapshot.recommended_price,
            expected_sell_through=item.price_channel_snapshot.expected_sell_through,
            final_route=item.final_route,
        )
    return _round_currency(total)


def _parse_iso8601(timestamp: str) -> datetime:
    return datetime.fromisoformat(timestamp.replace("Z", "+00:00"))


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _to_public_capture_image(record: CaptureImageStoredRecord) -> CaptureImageRecord:
    return CaptureImageRecord(**record.model_dump(exclude={"file_path"}))


def _to_public_capture_session(
    record: CaptureSessionStoredRecord,
) -> CaptureSessionRecord:
    return CaptureSessionRecord(**record.model_dump(exclude={"session_token"}))


def _guess_capture_extension(
    content_type: str,
    filename: str | None,
) -> str:
    if filename:
        suffix = Path(filename).suffix.lower()
        if suffix:
            return suffix

    if content_type in {"image/jpeg", "image/heic", "image/heif"}:
        return ".jpg"

    guessed = mimetypes.guess_extension(content_type)
    return guessed or ".jpg"


def _normalize_capture_condition(
    value: Condition | None,
) -> Condition:
    return value or LIVE_CAPTURE_DEFAULT_CONDITION


def _normalize_live_category_code(value: str | None) -> str:
    candidate = (value or "").strip().upper()
    return candidate if candidate in CATEGORY_LABELS else "M"


def _normalize_live_labels(raw_labels: list[str] | None) -> list[str]:
    labels: list[str] = []
    for label in raw_labels or []:
        normalized = " ".join(str(label).split()).strip().lower()
        if normalized and normalized not in labels:
            labels.append(normalized)
    return labels


def _normalize_live_missing_information(
    raw_missing_information: list[str] | None,
    *,
    has_condition_override: bool,
) -> list[str]:
    hidden_follow_up_flags = {"route_policy_review", "price_channel_prediction"}
    normalized: list[str] = []

    for field in raw_missing_information or []:
        candidate = _normalize_whitespace(str(field))
        if not candidate or candidate in hidden_follow_up_flags:
            continue
        if candidate == "condition_assessment":
            if has_condition_override:
                continue
            candidate = "condition_review"
        if has_condition_override and candidate == "condition_review":
            continue
        if candidate not in normalized:
            normalized.append(candidate)

    return normalized


def _capture_image_id_from_item_id(item_id: str) -> str | None:
    return item_id.removeprefix("item-") if item_id.startswith("item-capture-") else None


# _perceptual_fingerprint converts an image to a 16x16 binary hash for fast
# similarity comparison.  this is the fallback matching technique when the
# vision adapter is unavailable.  the hash is coarse enough to survive
# minor lighting or angle differences but precise enough to distinguish
# visually different products.
@lru_cache(maxsize=1024)
def _perceptual_fingerprint(image_path: str) -> tuple[int, ...]:
    from PIL import Image, ImageOps

    with Image.open(image_path) as image:
        normalized = ImageOps.exif_transpose(image).convert("L").resize((16, 16))
        pixels = list(normalized.tobytes())

    average = sum(pixels) / len(pixels)
    return tuple(1 if pixel >= average else 0 for pixel in pixels)


# _demo_bundle_fingerprint_index pre-computes fingerprints for all demo
# assets at first use so live capture matching is a simple linear scan.
@lru_cache(maxsize=1)
def _demo_bundle_fingerprint_index() -> tuple[tuple[str, tuple[int, ...]], ...]:
    indexed: list[tuple[str, tuple[int, ...]]] = []
    for bundle in DEMO_BUNDLES:
        demo_asset_path = DEMO_ASSET_DIR / f"{bundle.demo_item.image_id}.jpg"
        if not demo_asset_path.is_file():
            continue
        indexed.append(
            (
                bundle.demo_item.image_id,
                _perceptual_fingerprint(str(demo_asset_path)),
            )
        )
    return tuple(indexed)


# _match_capture_to_demo_bundle compares a live capture's fingerprint to all
# demo asset fingerprints and returns the closest match.  the hamming
# distance threshold is loose because the fallback path already signals low
# confidence to the caller.
def _match_capture_to_demo_bundle(image_path: str | Path):
    try:
        capture_fingerprint = _perceptual_fingerprint(str(image_path))
    except Exception:
        return None, None

    best_image_id: str | None = None
    best_distance: int | None = None
    for image_id, fingerprint in _demo_bundle_fingerprint_index():
        distance = sum(
            left != right
            for left, right in zip(capture_fingerprint, fingerprint, strict=False)
        )
        if best_distance is None or distance < best_distance:
            best_distance = distance
            best_image_id = image_id

    if not best_image_id:
        return None, None
    return DEMO_BUNDLE_BY_IMAGE_ID.get(best_image_id), best_distance


# _build_demo_match_price_seed adjusts a seeded demo price prediction by a
# condition multiplier.  this produces more realistic prices for live captures
# that matched a demo asset but have a different condition assessment.
def _build_demo_match_price_seed(
    *,
    request: PriceChannelPredictRequest,
    seed_prediction: PriceChannelPredictionRecord,
) -> dict[str, Any]:
    price_multiplier = {
        "excellent": 1.08,
        "good": 1.0,
        "fair": 0.78,
    }.get(request.condition, 1.0)
    sell_through_multiplier = {
        "excellent": 1.04,
        "good": 1.0,
        "fair": 0.86,
    }.get(request.condition, 1.0)

    recommended_price = _round_currency(
        max(seed_prediction.recommended_price * price_multiplier, 0.0)
    )
    price_low = _round_currency(max(seed_prediction.price_low * price_multiplier, 0.0))
    price_high = _round_currency(max(seed_prediction.price_high * price_multiplier, 0.0))
    expected_sell_through = round(
        min(seed_prediction.expected_sell_through * sell_through_multiplier, 0.95),
        4,
    )

    return {
        "recommended_price": recommended_price,
        "success_rate": expected_sell_through,
        "price_strategy": "demo-asset-match-fallback-v1",
        "pricing_curve": [
            {"price": price_low, "score": round(expected_sell_through * max(price_low, 0.01), 4)},
            {
                "price": recommended_price,
                "score": round(expected_sell_through * max(recommended_price, 0.01), 4)
                + 0.01,
            },
            {
                "price": price_high,
                "score": round(
                    max(expected_sell_through - 0.06, 0.0) * max(price_high, 0.01),
                    4,
                ),
            },
        ],
    }


# thriftcycleservice is the application logic layer.  fastapi routes stay
# thin and delegate all business decisions here.  the service owns demo
# classification, live capture fallback, price/channel normalization,
# deterministic rule evaluation, processed-item persistence, gaylord updates,
# and manager metrics.
class ThriftCycleService:
    def __init__(
        self,
        repository: ThriftCycleRepository,
        settings: BackendSettings,
    ) -> None:
        self.repository = repository
        self.settings = settings
        self.capture_storage_dir = Path(settings.capture_storage_dir)
        self.capture_storage_dir.mkdir(parents=True, exist_ok=True)

    async def health(self) -> dict[str, Any]:
        ok = await self.repository.ping()
        return {"ok": ok, "database": self.repository.db.name}

    async def get_demo_items(self) -> list[DemoItem]:
        return await self.repository.list_demo_items()

    def _capture_session_dir(self, session_id: str) -> Path:
        target = self.capture_storage_dir / session_id
        target.mkdir(parents=True, exist_ok=True)
        return target

    async def _sync_capture_session_status(
        self,
        session: CaptureSessionStoredRecord,
    ) -> CaptureSessionStoredRecord:
        if (
            session.status != "expired"
            and _parse_iso8601(session.expires_at) <= _utc_now()
        ):
            session = session.model_copy(update={"status": "expired"})
            session = await self.repository.replace_capture_session(session)
        return session

    async def _require_capture_session(
        self,
        session_id: str,
        session_token: str | None = None,
    ) -> CaptureSessionStoredRecord:
        session = await self.repository.get_capture_session(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Capture session not found.")

        session = await self._sync_capture_session_status(session)
        if session_token is not None and not secrets.compare_digest(
            session.session_token,
            session_token,
        ):
            raise HTTPException(status_code=401, detail="Invalid capture session token.")
        return session

    async def create_capture_session(
        self,
        request: CaptureSessionCreateRequest,
    ) -> CaptureSessionStoredRecord:
        now_dt = _utc_now()
        created_at = now_dt.replace(microsecond=0).isoformat().replace("+00:00", "Z")
        expires_at = (
            now_dt + timedelta(minutes=self.settings.capture_session_ttl_minutes)
        ).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        created_by = _normalize_whitespace(request.created_by or "") or None
        record = CaptureSessionStoredRecord(
            session_id=f"capture-{now_dt.strftime('%Y%m%dT%H%M%SZ')}-{secrets.token_hex(4)}",
            session_token=secrets.token_urlsafe(24),
            station_id=_validate_station_id(request.station_id),
            created_by=created_by,
            created_at=created_at,
            expires_at=expires_at,
            status="ready",
            latest_preview=None,
            latest_capture=None,
            recent_captures=[],
        )
        self._capture_session_dir(record.session_id)
        return await self.repository.create_capture_session(record)

    async def get_capture_session(self, session_id: str) -> CaptureSessionStoredRecord:
        session = await self._require_capture_session(session_id)
        return session

    async def connect_capture_session(
        self,
        session_id: str,
        request: CaptureSessionConnectRequest,
    ) -> CaptureSessionStoredRecord:
        session = await self._require_capture_session(session_id, request.session_token)
        if session.status == "expired":
            raise HTTPException(status_code=410, detail="Capture session has expired.")

        now = utc_now_iso()
        device_label = _normalize_whitespace(request.device_label or "") or None
        updated = session.model_copy(
            update={
                "connected_at": session.connected_at or now,
                "last_seen_at": now,
                "device_label": device_label or session.device_label,
                "status": "connected",
            }
        )
        return await self.repository.replace_capture_session(updated)

    async def get_capture_image_file(self, image_id: str) -> CaptureImageStoredRecord:
        image = await self.repository.get_capture_image(image_id)
        if not image:
            raise HTTPException(status_code=404, detail="Captured image not found.")

        file_path = Path(image.file_path)
        if not file_path.is_file():
            raise HTTPException(status_code=404, detail="Captured image file not found.")
        return image

    async def upload_capture_image(
        self,
        *,
        session_id: str,
        session_token: str,
        mode: str,
        source: str,
        width: int | None,
        height: int | None,
        upload: UploadFile,
    ) -> CaptureImageRecord:
        if mode not in {"preview", "capture"}:
            raise HTTPException(status_code=422, detail="mode must be preview or capture.")
        if source not in {"camera", "file"}:
            raise HTTPException(status_code=422, detail="source must be camera or file.")

        session = await self._require_capture_session(session_id, session_token)
        if session.status == "expired":
            raise HTTPException(status_code=410, detail="Capture session has expired.")

        raw_bytes = await upload.read()
        if not raw_bytes:
            raise HTTPException(status_code=422, detail="Uploaded image is empty.")
        if len(raw_bytes) > MAX_CAPTURE_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Uploaded image is too large.")

        content_type = (upload.content_type or "").strip().lower()
        if not content_type:
            content_type = mimetypes.guess_type(upload.filename or "")[0] or ""
        if not content_type.startswith("image/"):
            raise HTTPException(status_code=422, detail="Uploaded file must be an image.")

        image_id = f"capture-{secrets.token_hex(10)}"
        suffix = _guess_capture_extension(content_type, upload.filename)
        capture_path = self._capture_session_dir(session_id) / f"{image_id}{suffix}"
        capture_path.write_bytes(raw_bytes)

        stored_image = CaptureImageStoredRecord(
            image_id=image_id,
            session_id=session_id,
            mode=mode,  # type: ignore[arg-type]
            source=source,  # type: ignore[arg-type]
            image_url=f"{CAPTURE_IMAGE_URL_PREFIX}{image_id}",
            content_type=content_type,
            bytes_length=len(raw_bytes),
            width=width,
            height=height,
            original_filename=upload.filename,
            created_at=utc_now_iso(),
            file_path=str(capture_path),
        )
        await self.repository.create_capture_image(stored_image)

        public_image = _to_public_capture_image(stored_image)
        updated_fields: dict[str, Any] = {
            "connected_at": session.connected_at or public_image.created_at,
            "last_seen_at": public_image.created_at,
            "status": "connected",
        }
        prior_preview_id = session.latest_preview.image_id if session.latest_preview else None

        if mode == "preview":
            updated_fields["latest_preview"] = public_image
        else:
            updated_fields["latest_capture"] = public_image
            updated_fields["recent_captures"] = [
                public_image,
                *[
                    capture
                    for capture in session.recent_captures
                    if capture.image_id != public_image.image_id
                ],
            ][:MAX_RECENT_CAPTURES]

        updated_session = session.model_copy(update=updated_fields)
        await self.repository.replace_capture_session(updated_session)

        if mode == "preview" and prior_preview_id and prior_preview_id != public_image.image_id:
            prior_preview = await self.repository.get_capture_image(prior_preview_id)
            if prior_preview:
                Path(prior_preview.file_path).unlink(missing_ok=True)
                await self.repository.delete_capture_image(prior_preview_id)

        return public_image

    async def classify_intake(
        self, request: IntakeClassifyRequest
    ) -> IntakePredictionRecord:
        """Classify a demo item or backend-owned live capture.

        We keep seeded demo assets deterministic so reviewers see stable output.
        Uploaded capture images first try the vision adapter; if live credentials
        are absent or the adapter fails, we fall back to a local demo-asset match
        and finally to a conservative manual-review item.
        """

        now = utc_now_iso()
        image_id = request.image_id

        if image_id and image_id in DEMO_BUNDLE_BY_IMAGE_ID:
            seed = DEMO_BUNDLE_BY_IMAGE_ID[image_id]
            run_id = make_run_id("intake-run")
            record = seed.intake.model_copy(
                update={
                    "prediction_id": make_run_id("intake-pred"),
                    "run_id": run_id,
                    "created_at": now,
                    "brand_signal": seed.demo_item.brand_signal,
                    "detected_text": seed.demo_item.brand_signal,
                    "labels": [seed.demo_item.fine_class.lower()],
                }
            )
            await self.repository.create_model_run(
                ModelRunRecord(
                    run_id=run_id,
                    model_name="intake",
                    model_version=record.model_version,
                    input_count=1,
                    output_count=1,
                    status="completed",
                    started_at=now,
                    completed_at=now,
                    notes="demo-seeded intake classification",
                )
            )
            return await self.repository.create_intake_prediction(record)

        capture = await self.repository.get_capture_image(image_id)
        if capture:
            run_id = make_run_id("intake-run")
            prediction_id = make_run_id("intake-pred")
            condition = _normalize_capture_condition(request.condition_override)

            try:
                raw = vision_classify_image_to_record(
                    capture.file_path,
                    prediction_id=prediction_id,
                    run_id=run_id,
                    created_at=now,
                )
                category_code = _normalize_live_category_code(raw.get("category_code"))
                fine_class = (
                    _normalize_whitespace(str(raw.get("fine_class") or "")) or "camera capture"
                )
                detected_text = _normalize_whitespace(str(raw.get("detected_text") or "")) or None
                brand_signal = _normalize_whitespace(
                    str(raw.get("brand_signal") or detected_text or "")
                ) or None
                labels = _normalize_live_labels(raw.get("labels"))
                missing_information = _normalize_live_missing_information(
                    raw.get("missing_information"),
                    has_condition_override=request.condition_override is not None,
                )
                model_version = str(raw.get("model_version") or LIVE_CAPTURE_MODEL_VERSION)
                confidence = round(float(raw.get("confidence") or 0.0), 4)
                notes = "live iPhone capture classified through the vision adapter."
            except Exception as exc:
                fallback_bundle, fallback_distance = _match_capture_to_demo_bundle(
                    capture.file_path
                )
                if fallback_bundle:
                    category_code = fallback_bundle.intake.category_code
                    fine_class = fallback_bundle.intake.fine_class
                    detected_text = (
                        _normalize_whitespace(fallback_bundle.demo_item.brand_signal) or None
                    )
                    brand_signal = detected_text
                    labels = _normalize_live_labels(
                        fallback_bundle.intake.labels or [fine_class]
                    )
                    missing_information = [
                        "live_vision_unavailable",
                        "condition_review",
                        "demo_asset_match",
                    ]
                    model_version = LIVE_CAPTURE_FALLBACK_MODEL_VERSION
                    confidence = round(
                        max(0.18, 1.0 - ((fallback_distance or 0) / 256.0)) * 0.42,
                        4,
                    )
                    notes = (
                        "live iPhone capture matched to a local demo asset because the vision adapter was "
                        f"unavailable: {exc.__class__.__name__}"
                    )
                else:
                    category_code = "M"
                    fine_class = "camera capture"
                    detected_text = None
                    brand_signal = None
                    labels = ["camera capture"]
                    missing_information = [
                        "live_vision_unavailable",
                        "condition_review",
                    ]
                    model_version = LIVE_CAPTURE_FALLBACK_MODEL_VERSION
                    confidence = 0.12
                    notes = (
                        "live iPhone capture fell back to generic intake because the vision adapter was "
                        f"unavailable: {exc.__class__.__name__}"
                    )

            if request.condition_override is None and "condition_review" not in missing_information:
                missing_information.append("condition_review")

            record = IntakePredictionRecord(
                prediction_id=prediction_id,
                item_id=f"item-{capture.image_id}",
                image_id=capture.image_id,
                fine_class=fine_class,
                category_code=category_code,  # type: ignore[arg-type]
                category_label=CATEGORY_LABELS[category_code],  # type: ignore[index]
                condition=condition,
                route_hint=_derive_route_hint(
                    category_code=category_code,
                    condition=condition,
                    fine_class=fine_class,
                ),
                confidence=confidence,
                missing_information=missing_information,
                model_version=model_version,
                run_id=run_id,
                created_at=now,
                brand_signal=brand_signal,
                detected_text=detected_text,
                labels=labels or None,
            )
            await self.repository.create_model_run(
                ModelRunRecord(
                    run_id=run_id,
                    model_name="intake",
                    model_version=record.model_version,
                    input_count=1,
                    output_count=1,
                    status="completed",
                    started_at=now,
                    completed_at=now,
                    notes=notes,
                )
            )
            return await self.repository.create_intake_prediction(record)

        raise HTTPException(status_code=404, detail="Unknown image_id.")

    async def predict_price_channel(
        self, request: PriceChannelPredictRequest
    ) -> PriceChannelPredictionRecord:
        """Normalize pricing economics into the backend's route contract.

        The frontend never decides final route authority on its own.  It asks
        this service for price/channel output, then the deterministic rules
        layer decides how that output becomes a tag and operational route.
        """

        now = utc_now_iso()
        seed = DEMO_BUNDLE_BY_ITEM_ID.get(request.item_id)
        if seed:
            seed_prediction = seed.price_channel
            raw_result = {
                "recommended_price": seed_prediction.recommended_price,
                "success_rate": seed_prediction.expected_sell_through,
                "price_strategy": "demo-seeded-pricing-adapter-v1",
                "pricing_curve": [
                    {
                        "price": seed_prediction.price_low,
                        "score": round(seed_prediction.expected_sell_through * max(seed_prediction.price_low, 0.01), 4),
                    },
                    {
                        "price": seed_prediction.recommended_price,
                        "score": round(seed_prediction.expected_sell_through * max(seed_prediction.recommended_price, 0.01), 4) + 0.01,
                    },
                    {
                        "price": seed_prediction.price_high,
                        "score": round(max(seed_prediction.expected_sell_through - 0.06, 0.0) * max(seed_prediction.price_high, 0.01), 4),
                    },
                ],
            }
            recommended_route = seed_prediction.recommended_route
            channel_cost_estimate = seed_prediction.channel_cost_estimate
            confidence = seed_prediction.confidence
            explanation_note = seed_prediction.explanation
        else:
            capture_image_id = _capture_image_id_from_item_id(request.item_id)
            capture = (
                await self.repository.get_capture_image(capture_image_id)
                if capture_image_id
                else None
            )
            intake_prediction = (
                await self.repository.get_latest_intake_prediction(request.item_id)
                if capture
                else None
            )
            should_use_demo_asset_fallback = bool(
                capture
                and intake_prediction
                and intake_prediction.model_version == LIVE_CAPTURE_FALLBACK_MODEL_VERSION
                and request.condition not in {"damaged", "unsafe_unknown"}
            )
            fallback_bundle = None
            if should_use_demo_asset_fallback and capture:
                fallback_bundle, _ = _match_capture_to_demo_bundle(capture.file_path)

            if fallback_bundle:
                seed_prediction = fallback_bundle.price_channel
                raw_result = _build_demo_match_price_seed(
                    request=request,
                    seed_prediction=seed_prediction,
                )
                recommended_route = seed_prediction.recommended_route
                channel_cost_estimate = _route_cost(recommended_route)
                confidence = round(min(seed_prediction.confidence, 0.59), 4)
                explanation_note = (
                    "Local demo-asset fallback matched this capture to a nearby seeded example "
                    "because live vision classification was unavailable."
                )
            else:
                raw_result = _heuristic_price_seed(request)
                recommended_route = _derive_recommended_route(
                    category_code=request.category_code,
                    condition=request.condition,
                    fine_class=request.fine_class,
                )
                channel_cost_estimate = _route_cost(recommended_route)
                confidence = None
                explanation_note = (
                    f"Deterministic backend pricing heuristic generated from {request.category_code} / "
                    f"{_map_condition_to_alex(request.condition)}; route derived server-side from "
                    "category and condition."
                )

        run_id = make_run_id("price-channel-run")
        record = PriceChannelPredictionRecord(
            **build_price_channel_prediction_record(
                raw_result,
                item_id=request.item_id,
                recommended_route=recommended_route,
                channel_cost_estimate=channel_cost_estimate,
                model_version=PRICE_CHANNEL_MODEL_VERSION,
                prediction_id=make_run_id("price-channel-pred"),
                run_id=run_id,
                created_at=now,
                confidence=confidence,
                explanation_note=explanation_note,
            )
        )
        await self.repository.create_model_run(
            ModelRunRecord(
                run_id=run_id,
                model_name="price_channel",
                model_version=record.model_version,
                input_count=1,
                output_count=1,
                status="completed",
                started_at=now,
                completed_at=now,
                notes="pricing adapter output",
            )
        )
        return await self.repository.create_price_channel_prediction(record)

    async def evaluate_rules(
        self,
        request: RulesEvaluateRequest,
    ) -> RulesResultRecord:
        rules_result = _build_rules_result(
            intake=request.intake,
            price_channel=request.price_channel,
            production_date=request.production_date,
            location_id=request.location_id,
        )
        override_route, _ = _resolve_override(
            rules_result=rules_result,
            intake=request.intake,
            override_route=request.override_route,
            override_reason=None,
            require_reason=False,
        )
        return _apply_route_override(rules_result, override_route)

    async def create_gaylord(self, request: GaylordCreateRequest) -> GaylordRecord:
        now = utc_now_iso()
        record = GaylordRecord(
            gaylord_id=request.gaylord_id,
            rdc_number=request.rdc_number,
            location_id=request.location_id,
            category_code=request.category_code,
            category_label=CATEGORY_LABELS[request.category_code],
            date_opened=request.date_opened,
            fullness_percent=request.fullness_percent,
            status="full" if request.fullness_percent >= 100 else "open",
            qr_payload=f"THRIFTCYCLE|CONTAINER|{request.gaylord_id}|DEMO_QR",
            created_at=now,
            updated_at=now,
        )
        try:
            return await self.repository.create_gaylord(record)
        except DuplicateKeyError as exc:
            raise HTTPException(status_code=409, detail="gaylord_id already exists.") from exc

    async def update_gaylord_fullness(
        self,
        gaylord_id: str,
        request: GaylordFullnessUpdateRequest,
    ) -> GaylordRecord:
        existing = next(
            (gaylord for gaylord in await self.repository.list_gaylords() if gaylord.gaylord_id == gaylord_id),
            None,
        )
        if not existing:
            raise HTTPException(status_code=404, detail="Gaylord not found.")

        updated = await self.repository.update_gaylord_fullness(
            gaylord_id=gaylord_id,
            fullness_percent=request.fullness_percent,
            status=_resolve_gaylord_status(request.fullness_percent, existing.status),
            updated_at=utc_now_iso(),
        )
        if not updated:
            raise HTTPException(status_code=404, detail="Gaylord not found.")
        return updated

    async def create_processed_item(
        self,
        request: ProcessedItemCreateRequest,
    ) -> ProcessedItemRecord:
        """Persist an accepted station item after validating its provenance.

        A processed item must reference existing intake and price/channel
        predictions.  That guards the dashboard against arbitrary frontend
        payloads and lets the record preserve the full prediction/rules
        snapshots that produced the final Goodwill-style tag.
        """

        existing = await self.repository.get_processed_item(request.intake.item_id)
        if existing:
            raise HTTPException(status_code=409, detail="Item already processed.")

        if not await self.repository.intake_prediction_exists(request.intake.prediction_id):
            raise HTTPException(status_code=422, detail="intake.prediction_id does not exist.")
        if not await self.repository.price_channel_prediction_exists(request.price_channel.prediction_id):
            raise HTTPException(status_code=422, detail="price_channel.prediction_id does not exist.")

        timestamp = request.timestamp or utc_now_iso()
        accepted_by = _validate_operator_alias(request.accepted_by)
        station_id = _validate_station_id(request.station_id)

        base_rules_result = _build_rules_result(
            intake=request.intake,
            price_channel=request.price_channel,
            production_date=timestamp,
            location_id=request.location_id,
        )
        override_route, override_reason = _resolve_override(
            rules_result=base_rules_result,
            intake=request.intake,
            override_route=request.override_route,
            override_reason=request.staff_override_reason,
            require_reason=True,
        )
        rules_result = _apply_route_override(
            base_rules_result,
            override_route,
            override_reason,
        )
        rules_result = await self.repository.create_rules_result(rules_result)

        record = ProcessedItemRecord(
            item_id=request.intake.item_id,
            image_id=request.intake.image_id,
            intake_prediction_id=request.intake.prediction_id,
            price_channel_prediction_id=request.price_channel.prediction_id,
            rules_result_id=rules_result.rules_result_id,
            intake_snapshot=request.intake,
            price_channel_snapshot=request.price_channel,
            rules_result_snapshot=rules_result,
            final_route=rules_result.final_route,
            staff_override_route=override_route,
            staff_override_reason=override_reason,
            category_code=request.intake.category_code,
            category_label=request.intake.category_label,
            recommended_price=request.price_channel.recommended_price,
            tag_id=rules_result.tag.tag_id,
            tag_color=rules_result.tag.tag_color,
            barcode_payload=rules_result.tag.barcode_payload,
            accepted_by=accepted_by,
            location_id=request.location_id,
            rdc_number=request.rdc_number,
            station_id=station_id,
            timestamp=timestamp,
            created_at=timestamp,
            updated_at=timestamp,
            ecommerce_handoff=(
                _build_ecommerce_handoff(
                    intake=request.intake,
                    timestamp=timestamp,
                )
                if rules_result.final_route == "ecommerce_candidate"
                else None
            ),
            demo_item=request.demo_item,
        )

        try:
            record = await self.repository.create_processed_item(record)
        except DuplicateKeyError as exc:
            await self.repository.delete_rules_result(rules_result.rules_result_id)
            raise HTTPException(status_code=409, detail="Item already processed.") from exc
        except Exception:
            await self.repository.delete_rules_result(rules_result.rules_result_id)
            raise

        await self._bump_matching_gaylord(record)
        return record

    async def update_processed_item_ecommerce_handoff(
        self,
        item_id: str,
        request: ProcessedItemEcommerceHandoffUpdateRequest,
    ) -> ProcessedItemRecord:
        record = await self.repository.get_processed_item(item_id)
        if not record:
            raise HTTPException(status_code=404, detail="Processed item not found.")
        if not record.ecommerce_handoff:
            raise HTTPException(status_code=404, detail="E-commerce handoff not found.")
        if record.ecommerce_handoff.status != "pending_review":
            raise HTTPException(status_code=409, detail="E-commerce handoff has already been reviewed.")

        review_note = None
        if request.review_note is not None:
            review_note = _normalize_whitespace(request.review_note)
            if not review_note:
                raise HTTPException(status_code=422, detail="review_note must not be blank.")

        updated_at = utc_now_iso()
        updated = await self.repository.update_processed_item_ecommerce_handoff(
            item_id=item_id,
            status=request.status,
            review_note=review_note,
            reviewed_at=updated_at,
            updated_at=updated_at,
        )
        if not updated:
            raise HTTPException(status_code=404, detail="Processed item not found.")
        return updated

    # _bump_matching_gaylord increments the fullest open gaylord in the same
    # category, location, and rdc as the newly processed item.  the 3-point
    # increment is a rough estimate per item; real weight data would replace
    # this in a production system.
    async def _bump_matching_gaylord(self, item: ProcessedItemRecord) -> None:
        gaylords = await self.repository.list_gaylords()
        matching = [
            gaylord
            for gaylord in gaylords
            if gaylord.status == "open"
            and gaylord.category_code == item.category_code
            and gaylord.location_id == item.location_id
            and gaylord.rdc_number == item.rdc_number
        ]
        if not matching:
            return

        target = max(matching, key=lambda gaylord: gaylord.fullness_percent)
        new_fullness = min(100, target.fullness_percent + 3)
        await self.repository.update_gaylord_fullness(
            gaylord_id=target.gaylord_id,
            fullness_percent=new_fullness,
            status=_resolve_gaylord_status(new_fullness, target.status),
            updated_at=utc_now_iso(),
        )

    async def get_dashboard_metrics(self) -> DashboardMetrics:
        """Aggregate manager-facing metrics from processed items and Gaylords."""

        processed_items = await self.repository.list_processed_items(
            date_prefix=_date_prefix(utc_now_iso())
        )
        gaylords = await self.repository.list_gaylords()
        processed_items = sorted(processed_items, key=lambda item: item.timestamp, reverse=True)
        salvage_recycling_count = sum(
            1 for item in processed_items if item.final_route in SALVAGE_OR_RECYCLING_ROUTES
        )
        as_of_timestamp = processed_items[0].timestamp if processed_items else utc_now_iso()

        return DashboardMetrics(
            as_of_timestamp=as_of_timestamp,
            open_gaylords=_get_open_gaylords(gaylords),
            items_processed_today=len(processed_items),
            ecommerce_candidates_today=sum(
                1 for item in processed_items if item.final_route == "ecommerce_candidate"
            ),
            salvage_recycling_candidates_today=salvage_recycling_count,
            reprocess_required_today=sum(
                1 for item in processed_items if item.final_route == "reprocess"
            ),
            pickup_priority=_pickup_priority(gaylords),
            staffing_note=_staffing_note(processed_items),
            expected_net_revenue_today=_expected_net_revenue(processed_items),
            expected_gross_revenue_today=_expected_gross_revenue(processed_items),
            landfill_diversion_estimate_lbs=_round_tenths(
                salvage_recycling_count * DEMO_DIVERSION_LBS_PER_SALVAGE_OR_RECYCLING_ITEM
            ),
            route_breakdown=_count_by_route(processed_items),
            category_breakdown=_count_by_category(processed_items),
            recent_items=processed_items,
        )
