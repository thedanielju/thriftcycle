from __future__ import annotations

from typing import Any, Mapping

from pricing_support import make_run_id, utc_now_iso


def _coerce_prediction_result(result: Any) -> dict[str, Any]:
    if hasattr(result, "to_dict"):
        payload = result.to_dict()
    elif isinstance(result, Mapping):
        payload = dict(result)
    else:
        raise TypeError("Prediction result must be a mapping or expose to_dict().")

    required = {
        "recommended_price",
        "success_rate",
        "price_strategy",
        "pricing_curve",
    }
    missing = [key for key in sorted(required) if key not in payload]
    if missing:
        raise ValueError("Missing required prediction fields: " + ", ".join(missing))
    return payload


def derive_price_band(
    pricing_curve: list[dict[str, float]],
    *,
    fallback_price: float,
    score_tolerance: float = 0.97,
) -> tuple[float, float]:
    if not pricing_curve:
        return round(float(fallback_price), 2), round(float(fallback_price), 2)

    # we widen the band to every price within score_tolerance of the best score so a
    # near-optimal competitor price still counts as in-band rather than a single point.
    best_score = max(float(point["score"]) for point in pricing_curve)
    floor_score = best_score * score_tolerance
    competitive_prices = [
        round(float(point["price"]), 2)
        for point in pricing_curve
        if float(point["score"]) >= floor_score
    ]
    if not competitive_prices:
        return round(float(fallback_price), 2), round(float(fallback_price), 2)

    fallback_price = round(float(fallback_price), 2)
    return min(*competitive_prices, fallback_price), max(*competitive_prices, fallback_price)


def _confidence_proxy(success_rate: float) -> float:
    # we treat distance from a coin flip as confidence so a 0.1 or 0.9 success rate
    # both read as a strong signal while 0.5 reads as the weakest.
    return round(max(success_rate, 1.0 - success_rate), 4)


def build_price_channel_prediction_record(
    result: Any,
    *,
    item_id: str,
    recommended_route: str,
    channel_cost_estimate: float,
    model_version: str,
    prediction_id: str | None = None,
    run_id: str | None = None,
    created_at: str | None = None,
    confidence: float | None = None,
    explanation_note: str | None = None,
    score_tolerance: float = 0.97,
) -> dict[str, Any]:
    if not item_id.strip():
        raise ValueError("item_id is required for canonical price/channel output.")
    if not recommended_route.strip():
        raise ValueError("recommended_route is required for canonical price/channel output.")
    if channel_cost_estimate < 0:
        raise ValueError("channel_cost_estimate cannot be negative.")

    payload = _coerce_prediction_result(result)
    recommended_price = round(float(payload["recommended_price"]), 2)
    success_rate = round(float(payload["success_rate"]), 4)
    price_low, price_high = derive_price_band(
        list(payload["pricing_curve"]),
        fallback_price=recommended_price,
        score_tolerance=score_tolerance,
    )

    expected_margin_dollars = round(recommended_price - float(channel_cost_estimate), 2)
    expected_margin_rate = None
    if recommended_price > 0:
        expected_margin_rate = round(expected_margin_dollars / recommended_price, 4)

    expected_net_revenue = round(expected_margin_dollars * success_rate, 2)
    proxy_confidence = _confidence_proxy(success_rate)
    route_note = (
        "recommended_route was derived by the backend because the pricing model predicts pricing and sell-through, "
        "not channel routing."
    )
    explanation_parts = [
        f"the pricing model optimized price using {payload['price_strategy']}.",
        route_note,
    ]
    if explanation_note:
        explanation_parts.append(explanation_note.strip())

    return {
        "prediction_id": prediction_id or make_run_id("price-channel-pred"),
        "item_id": item_id,
        "recommended_route": recommended_route,
        "recommended_price": recommended_price,
        "price_low": price_low,
        "price_high": price_high,
        "expected_sell_through": success_rate,
        "expected_margin_dollars": expected_margin_dollars,
        "expected_margin_rate": expected_margin_rate,
        "channel_cost_estimate": round(float(channel_cost_estimate), 2),
        "expected_net_revenue": expected_net_revenue,
        "confidence": proxy_confidence if confidence is None else round(float(confidence), 4),
        "explanation": " ".join(explanation_parts),
        "model_version": model_version,
        "run_id": run_id or make_run_id("price-channel-run"),
        "created_at": created_at or utc_now_iso(),
    }
