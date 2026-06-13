from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


# literal types constrain the api contract to a known vocabulary.  the frontend
# and rules engine branch on these exact strings, so a typo at the boundary
# fails fast instead of silently producing a wrong route or tag color.
CategoryCode = Literal["B", "S", "C", "M", "L", "E", "EXT"]
Condition = Literal["excellent", "good", "fair", "damaged", "unsafe_unknown"]
Route = Literal[
    "sales_floor",
    "ecommerce_candidate",
    "outlet",
    "textile_salvage",
    "book_salvage",
    "electronics_recycling",
    "plastic_film_recycling",
    "glass_recycling",
    "rigid_plastic_recycling",
    "paper_recycling",
    "trash",
    "reprocess",
    "special_handling",
]
TagColor = Literal["blue", "purple", "pink", "green", "yellow", "orange"]
GaylordStatus = Literal["open", "full", "picked_up", "processing", "closed"]
PickupPriority = Literal["low", "medium", "high", "critical"]
ModelName = Literal["intake", "price_channel"]
ModelRunStatus = Literal["running", "completed", "failed"]
SourceType = Literal["demo", "capture"]
CaptureUploadMode = Literal["preview", "capture"]
CaptureSource = Literal["camera", "file"]
CaptureSessionStatus = Literal["ready", "connected", "expired"]
# staff override reason codes are enumerated so the dashboard can aggregate
# override patterns without parsing free-text notes.
StaffOverrideReasonCode = Literal[
    "condition_mismatch",
    "merchandising_judgment",
    "missing_tag_or_info",
    "safety_or_damage_check",
    "high_value_or_authenticity",
    "manager_direction",
]
EcommerceHandoffStatus = Literal["pending_review", "ready_for_handoff", "suppressed"]
EcommerceHandoffReviewStatus = Literal["ready_for_handoff", "suppressed"]


# single-letter codes match the physical tag printer convention used in
# goodwill retail stores.
CATEGORY_LABELS: dict[CategoryCode, str] = {
    "B": "Books",
    "S": "Shoes",
    "C": "Cloth",
    "M": "Miscellaneous",
    "L": "Linens",
    "E": "Electrical",
    "EXT": "Extension",
}

# pickup priority is driven by the fullest gaylord in the yard.  threshold
# values map to the operational escalation path at a regional distribution
# center.
PICKUP_PRIORITY_THRESHOLDS = {
    "medium": 60,
    "high": 80,
    "critical": 90,
}

# demo reference timestamp anchors all seeded records to the same instant so
# the demo dashboard always shows a coherent snapshot.
DEMO_REFERENCE_TIMESTAMP = "2026-04-18T15:42:00Z"
DEFAULT_LOCATION_ID = "GGW-DC-01"
DEFAULT_RDC_NUMBER = "014"


# strictmodel forbids extra fields so an accidental client typo (e.g.
# "catgory_code") is rejected at the pydantic boundary instead of being
# silently dropped.
class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class DemoItem(StrictModel):
    image_id: str
    image_url: str
    fine_class: str
    category_code: CategoryCode
    condition: Condition
    brand_signal: str = ""
    staff_note: str = ""
    source_type: SourceType = "demo"
    capture_session_id: str | None = None
    captured_at: str | None = None


class IntakePredictionRecord(StrictModel):
    prediction_id: str
    item_id: str
    image_id: str
    fine_class: str
    category_code: CategoryCode
    category_label: str
    condition: Condition
    route_hint: Route
    confidence: float
    # missing_information drives the frontend's "needs review" badges.  the
    # service layer normalizes these flags so clients never see raw model
    # internals like route_policy_review.
    missing_information: list[str]
    model_version: str
    run_id: str
    created_at: str
    brand_signal: str | None = None
    detected_text: str | None = None
    labels: list[str] | None = None


class PriceChannelPredictionRecord(StrictModel):
    prediction_id: str
    item_id: str
    recommended_route: Route
    recommended_price: float
    price_low: float
    price_high: float
    expected_sell_through: float
    expected_margin_dollars: float
    expected_margin_rate: float | None = None
    channel_cost_estimate: float
    expected_net_revenue: float
    confidence: float
    explanation: str
    model_version: str
    run_id: str
    created_at: str


class RulesTag(StrictModel):
    project_prefix: str
    tag_id: str
    item_id: str
    location_id: str
    category_code: CategoryCode
    # tag color rotates weekly so floor staff can visually spot stale items.
    tag_color: TagColor
    price: float
    production_date: str
    # markdown and pull dates follow the standard 28/35-day goodwill retail
    # schedule baked into the rules engine.
    markdown_date: str
    pull_date: str
    barcode_payload: str
    route: Route
    staff_override_allowed: bool


class RulesResultRecord(StrictModel):
    rules_result_id: str
    item_id: str
    intake_prediction_id: str
    price_channel_prediction_id: str
    final_route: Route
    route_explanation: str
    warnings: list[str]
    tag: RulesTag
    rules_version: str
    created_at: str
    staff_override_route: Route | None = None


class EcommerceHandoff(StrictModel):
    status: EcommerceHandoffStatus
    draft_title: str
    draft_category: str
    condition_note: str
    labor_shipping_note: str
    review_note: str | None = None
    reviewed_at: str | None = None
    created_at: str
    updated_at: str


class ProcessedItemRecord(StrictModel):
    item_id: str
    image_id: str
    intake_prediction_id: str
    price_channel_prediction_id: str
    rules_result_id: str
    # snapshots preserve the prediction state at acceptance time so that later
    # model retraining does not silently change the historical record.
    intake_snapshot: IntakePredictionRecord
    price_channel_snapshot: PriceChannelPredictionRecord
    rules_result_snapshot: RulesResultRecord
    final_route: Route
    staff_override_route: Route | None = None
    staff_override_reason: StaffOverrideReasonCode | None = None
    category_code: CategoryCode
    category_label: str
    recommended_price: float
    tag_id: str
    tag_color: TagColor
    barcode_payload: str
    accepted_by: str
    location_id: str
    rdc_number: str
    station_id: str | None = None
    timestamp: str
    created_at: str
    updated_at: str
    ecommerce_handoff: EcommerceHandoff | None = None
    demo_item: DemoItem | None = None


class GaylordRecord(StrictModel):
    gaylord_id: str
    rdc_number: str
    location_id: str
    category_code: CategoryCode
    category_label: str
    date_opened: str
    # fullness is a manual estimate entered by floor staff.  the validator
    # keeps it in [0, 100] so the dashboard does not show impossible values.
    fullness_percent: int
    status: GaylordStatus
    qr_payload: str
    created_at: str | None = None
    updated_at: str | None = None

    @model_validator(mode="after")
    def validate_fullness(self) -> "GaylordRecord":
        if not 0 <= self.fullness_percent <= 100:
            raise ValueError("fullness_percent must be between 0 and 100.")
        return self


class ModelRunRecord(StrictModel):
    run_id: str
    model_name: ModelName
    model_version: str
    input_count: int
    output_count: int | None = None
    status: ModelRunStatus
    started_at: str
    completed_at: str | None = None
    notes: str | None = None
    error: str | None = None


class DashboardMetrics(StrictModel):
    as_of_timestamp: str
    open_gaylords: list[GaylordRecord]
    items_processed_today: int
    ecommerce_candidates_today: int
    salvage_recycling_candidates_today: int
    reprocess_required_today: int
    pickup_priority: PickupPriority
    staffing_note: str
    expected_net_revenue_today: float
    expected_gross_revenue_today: float
    # landfill diversion is estimated per salvage/recycling item to give
    # operations a rough sustainability signal without requiring actual
    # weight data from the processing line.
    landfill_diversion_estimate_lbs: float
    route_breakdown: dict[str, int]
    category_breakdown: dict[str, int]
    recent_items: list[ProcessedItemRecord]


class HealthResponse(StrictModel):
    ok: bool
    database: str


class CaptureImageRecord(StrictModel):
    image_id: str
    session_id: str
    mode: CaptureUploadMode
    source: CaptureSource
    image_url: str
    content_type: str
    bytes_length: int
    width: int | None = None
    height: int | None = None
    original_filename: str | None = None
    created_at: str


# stored variants include server-side-only fields (file_path, session_token)
# that must never appear in api responses.
class CaptureImageStoredRecord(CaptureImageRecord):
    file_path: str


class CaptureSessionRecord(StrictModel):
    session_id: str
    station_id: str
    created_by: str | None = None
    created_at: str
    expires_at: str
    connected_at: str | None = None
    last_seen_at: str | None = None
    device_label: str | None = None
    status: CaptureSessionStatus
    # connect_url is populated per-request from the current host headers, so
    # it is absent in the stored record and only added in api responses.
    connect_url: str | None = None
    latest_preview: CaptureImageRecord | None = None
    latest_capture: CaptureImageRecord | None = None
    # recent captures cap at 8 so the session record does not grow unbounded
    # during a long capture shift.
    recent_captures: list[CaptureImageRecord] = Field(default_factory=list)


class CaptureSessionStoredRecord(CaptureSessionRecord):
    # session_token must be stored but never returned to the client.  the
    # repository keeps it so reconnection can verify ownership.
    session_token: str


class IntakeClassifyRequest(StrictModel):
    image_id: str
    condition_override: Condition | None = None


class CaptureSessionCreateRequest(StrictModel):
    station_id: str
    created_by: str | None = None


class CaptureSessionConnectRequest(StrictModel):
    session_token: str
    device_label: str | None = None


class PriceChannelPredictRequest(StrictModel):
    item_id: str
    fine_class: str
    category_code: CategoryCode
    condition: Condition
    route_hint: Route
    brand_signal: str | None = None


class RulesEvaluateRequest(StrictModel):
    intake: IntakePredictionRecord
    price_channel: PriceChannelPredictionRecord
    override_route: Route | None = None
    production_date: str | None = None
    location_id: str | None = None


class ProcessedItemCreateRequest(StrictModel):
    demo_item: DemoItem | None = None
    intake: IntakePredictionRecord
    price_channel: PriceChannelPredictionRecord
    override_route: Route | None = None
    staff_override_reason: StaffOverrideReasonCode | None = None
    # we accept accepted_by in the request json because the demo ships without an
    # auth layer; a real deployment would derive it from the operator session.
    accepted_by: str | None = None
    location_id: str = DEFAULT_LOCATION_ID
    rdc_number: str = DEFAULT_RDC_NUMBER
    station_id: str | None = None
    timestamp: str | None = None


class ProcessedItemEcommerceHandoffUpdateRequest(StrictModel):
    status: EcommerceHandoffReviewStatus
    review_note: str | None = None


class GaylordCreateRequest(StrictModel):
    gaylord_id: str
    rdc_number: str
    location_id: str
    category_code: CategoryCode
    date_opened: str
    fullness_percent: int = Field(ge=0, le=100)


class GaylordFullnessUpdateRequest(StrictModel):
    fullness_percent: int = Field(ge=0, le=100)
