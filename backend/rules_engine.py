from __future__ import annotations

from datetime import UTC, datetime, timedelta

from backend.schemas import (
    CategoryCode,
    IntakePredictionRecord,
    PriceChannelPredictionRecord,
    Route,
    RulesResultRecord,
    RulesTag,
    TagColor,
)


# tag color rotates by iso week number so floor staff can visually identify
# which week an item was processed.  the six-color cycle matches goodwill's
# standard retail rotation.
TAG_COLOR_ROTATION: list[TagColor] = [
    "blue",
    "purple",
    "pink",
    "green",
    "yellow",
    "orange",
]
PROJECT_PREFIX = "THRIFTCYCLE"
DEMO_LOCATION_ID = "GGW-DC-01"
RULES_VERSION = "rules-v1"

# material recovery routes represent public sustainability partnerships that
# goodwill publicly lists on their website.  the rules engine routes damaged
# items to the correct recovery channel based on material type.
MATERIAL_RECOVERY_ROUTES: set[Route] = {
    "book_salvage",
    "electronics_recycling",
    "plastic_film_recycling",
    "glass_recycling",
    "rigid_plastic_recycling",
    "paper_recycling",
}


def _parse_datetime(value: str | None) -> datetime:
    # a missing production date defaults to now so the rules engine can still
    # produce a valid tag even if the client omits the timestamp.
    if not value:
        return datetime.now(UTC)

    normalized = value.replace("Z", "+00:00")
    return datetime.fromisoformat(normalized).astimezone(UTC)


def _get_iso_week_number(value: datetime) -> int:
    return value.isocalendar().week


def compute_tag_color(production_date: datetime) -> TagColor:
    return TAG_COLOR_ROTATION[_get_iso_week_number(production_date) % len(TAG_COLOR_ROTATION)]


def _to_iso_date(value: datetime) -> str:
    return value.date().isoformat()


# the 28-day markdown and 35-day pull schedule mirrors the standard goodwill
# retail lifecycle.  markdown triggers a price reduction; pull removes the
# item from the sales floor for disposal or salvage.
def compute_tag_dates(production_date: datetime) -> dict[str, str]:
    base = datetime(
        production_date.year,
        production_date.month,
        production_date.day,
        tzinfo=UTC,
    )
    return {
        "markdown_date": _to_iso_date(base + timedelta(days=28)),
        "pull_date": _to_iso_date(base + timedelta(days=35)),
    }


def _is_material_recovery_route(route: Route) -> bool:
    return route in MATERIAL_RECOVERY_ROUTES


# each explanation references a publicly listed goodwill sustainability
# program so the demo output is factually grounded.
def _material_recovery_explanation(route: Route) -> str:
    explanations = {
        "electronics_recycling": "GGW publicly lists Dell Reconnect electronics recycling; damaged electronics route there in this demo.",
        "plastic_film_recycling": "GGW publicly lists Trex plastic film recycling; clean bags and film route there in this demo.",
        "glass_recycling": "GGW publicly lists glass processing; unsellable glass routes to glass recycling in this demo.",
        "rigid_plastic_recycling": "GGW publicly lists rigid plastics recycling; unsellable rigid plastic routes there in this demo.",
        "paper_recycling": "GGW publicly lists paper and cardboard recycling; unsellable paper goods route there in this demo.",
        "book_salvage": "GGW publicly confirms salvage channels; damaged books route to book salvage for paper recovery in this demo.",
    }
    return explanations.get(route, "Item routes to a public material recovery channel in this demo.")


def _get_material_recovery_route(
    intake: IntakePredictionRecord,
    price_channel: PriceChannelPredictionRecord,
) -> Route | None:
    # check price channel first because it may have already chosen a specific
    # recovery route.  fall back to the intake route hint.
    if _is_material_recovery_route(price_channel.recommended_route):
        return price_channel.recommended_route
    if _is_material_recovery_route(intake.route_hint):
        return intake.route_hint
    return None


# the barcode payload is a pipe-delimited string that a scanner or mobile app
# can parse without a database lookup.  order matters: the frontend barcode
# component expects fields in this exact sequence.
def _build_demo_barcode_payload(
    *,
    tag_id: str,
    location_id: str,
    category_code: CategoryCode,
    tag_color: TagColor,
    production_date: str,
    price: float,
    route: Route,
) -> str:
    return "|".join(
        [
            PROJECT_PREFIX,
            tag_id,
            location_id,
            category_code,
            tag_color.upper(),
            production_date,
            f"{price:.2f}",
            route.upper(),
        ]
    )


# determine_route is the core decision function.  it prioritizes safety first
# (unsafe_unknown always goes to special_handling), then damage-based recovery,
# then confidence-weighted model output, then the intake route hint as a
# fallback, and finally reprocess as the safety net.
def determine_route(
    intake: IntakePredictionRecord,
    price_channel: PriceChannelPredictionRecord,
) -> tuple[Route, str, list[str]]:
    warnings: list[str] = []

    if intake.condition == "unsafe_unknown":
        warning = "Item requires safety inspection before any channel."
        warnings.append(warning)
        return "special_handling", warning, warnings

    if intake.condition == "damaged":
        # category-specific salvage paths route to the right material stream
        # before falling back to the generic trash route.
        recovery_route = _get_material_recovery_route(intake, price_channel)

        if intake.category_code in {"C", "L"}:
            return (
                "textile_salvage",
                "Damaged textile skips shelf labor and routes to textile salvage to recover material value.",
                warnings,
            )
        if intake.category_code == "B":
            return "book_salvage", _material_recovery_explanation("book_salvage"), warnings
        if intake.category_code == "E":
            return (
                "electronics_recycling",
                _material_recovery_explanation("electronics_recycling"),
                warnings,
            )
        if recovery_route:
            return recovery_route, _material_recovery_explanation(recovery_route), warnings

        return (
            "trash",
            "Damaged item has no recoverable value in available channels; routing to disposal.",
            warnings,
        )

    # the 0.65 confidence threshold was chosen so the price channel model can
    # override the intake hint only when it has a strong enough signal.
    # below that, the intake hint is safer because it was derived from
    # category and condition rules rather than a noisy price prediction.
    if (
        price_channel.confidence >= 0.65
        and price_channel.recommended_route not in {"trash", "reprocess"}
    ):
        return price_channel.recommended_route, price_channel.explanation, warnings

    if intake.condition in {"excellent", "good", "fair"}:
        return (
            intake.route_hint,
            "Price/channel model lacked confidence; following intake model route hint.",
            warnings,
        )

    warning = "Insufficient data for routing; send to reprocess."
    warnings.append(warning)
    return "reprocess", warning, warnings


# apply_rules is the single entry point that wires together route decision,
# tag generation, and barcode construction.  the service layer calls this and
# then optionally applies a staff override on top.
def apply_rules(
    intake: IntakePredictionRecord,
    price_channel: PriceChannelPredictionRecord,
    *,
    production_date: str | None = None,
    location_id: str | None = None,
    rules_result_id: str,
) -> RulesResultRecord:
    effective_production_date = _parse_datetime(production_date)
    tag_color = compute_tag_color(effective_production_date)
    tag_dates = compute_tag_dates(effective_production_date)
    final_route, explanation, warnings = determine_route(intake, price_channel)

    tag_id = f"TAG-{intake.item_id}"
    location_id = location_id or DEMO_LOCATION_ID
    production_date_iso = _to_iso_date(effective_production_date)
    created_at = effective_production_date.replace(microsecond=0).isoformat().replace("+00:00", "Z")

    tag = RulesTag(
        project_prefix=PROJECT_PREFIX,
        tag_id=tag_id,
        item_id=intake.item_id,
        location_id=location_id,
        category_code=intake.category_code,
        tag_color=tag_color,
        price=price_channel.recommended_price,
        production_date=production_date_iso,
        markdown_date=tag_dates["markdown_date"],
        pull_date=tag_dates["pull_date"],
        barcode_payload=_build_demo_barcode_payload(
            tag_id=tag_id,
            location_id=location_id,
            category_code=intake.category_code,
            tag_color=tag_color,
            production_date=production_date_iso,
            price=price_channel.recommended_price,
            route=final_route,
        ),
        route=final_route,
        # staff_override_allowed starts true and is later narrowed by the
        # service layer based on route and condition context.
        staff_override_allowed=True,
    )

    return RulesResultRecord(
        rules_result_id=rules_result_id,
        item_id=intake.item_id,
        intake_prediction_id=intake.prediction_id,
        price_channel_prediction_id=price_channel.prediction_id,
        final_route=final_route,
        route_explanation=explanation,
        warnings=warnings,
        tag=tag,
        rules_version=RULES_VERSION,
        created_at=created_at,
    )
