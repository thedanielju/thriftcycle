# Unified Schema

This document is the canonical target contract for adapters and persistence.
It is not a claim that the current frontend runtime already uses every field below.

## Current Implemented Contract Boundary

The live TypeScript runtime in `frontend/src/types/index.ts` currently exposes:

- `IntakePrediction`
- `PriceChannelPrediction`
- `RulesResult`
- `Tag`
- `Gaylord`
- `ProcessedItem`
- `DashboardMetrics`

Important current gaps:

- the live browser record shape is still thinner than the persisted backend record family; it mirrors operational acceptance fields but not every stored snapshot/detail
- the frontend still carries thinner UI models than the backend-owned persisted records
- the vision adapter record is still thinner than the full frontend `IntakePrediction` contract because condition and route policy remain separate concerns
- frontend view models remain intentionally smaller than the persisted/backend-facing record family documented below

## Identity And Lineage

### Database-only identity

- `_id`: MongoDB document key. Treat it as backend metadata, never as the app's primary identifier.

### App-facing identifiers

- `image_id`: stable identifier for an image capture or demo image; in the shipped intake API it can be either a seeded demo-item key or a backend-owned live capture key created through a capture session
- `item_id`: identifier that ties together intake predictions, price/channel predictions, rules output, and accepted-item records
- `prediction_id`: identifier for one specific model output instance
- `rules_result_id`: identifier for one specific rules-layer output
- `tag_id`: generated operational tag identifier
- `gaylord_id`: container identifier
- `run_id`: model-run identifier

Operational provenance key:

- `rdc_number`: site/container provenance identifier used in intake, processed-item, and container records; use `rdc_number` spelling in contracts and treat older `rdc_num` naming as deprecated

Persisted/backend-facing contracts should treat `image_id`, `item_id`, `prediction_id`, `run_id`, `rules_result_id`, `tag_id`, record timestamps, and rules/model versions as mandatory. Smaller UI-facing models may expose only the subset they need.

## Route And Category Semantics

- `route_hint`: intake classifier suggestion; not the final decision
- `recommended_route`: advisory price/channel recommendation before final deterministic rules
- `final_route`: rules-layer output after safety, damage, precedence, and override handling
- `staff_override_route`: explicit human override stored on accepted-item records when present
- `staff_override_reason`: short reason code required when an allowed inline operator route change differs from the rules result

Operator override policy for final ship:

- default inline actions are `Accept & Tag`, `Send to Reprocess`, `Hold for Review`, and a constrained `Change sale route`
- inline sale-route changes should stay within `sales_floor`, `outlet`, and `ecommerce_candidate`
- recovery/disposal routes remain rules-driven or supervisor-only, not casual frontline overrides

Category ownership:

- intake may emit `category_code`
- rules remain the final authority if there is disagreement between model output and deterministic policy

## Canonical Persisted Records

### DemoItem

- `image_id`, `image_url`, `fine_class`, `category_code`, `condition`, optional `brand_signal`, optional `staff_note`

This remains a lightweight selection object for demo-mode flows.

### IntakePredictionRecord

- `prediction_id`, `item_id`, `image_id`, `fine_class`, `category_code`, `category_label`, `condition`, `route_hint`, `confidence`, `missing_information`, `model_version`, `run_id`, `created_at`

### PriceChannelPredictionRecord

- `prediction_id`, `item_id`, `recommended_route`, `recommended_price`, `price_low`, `price_high`, `expected_sell_through`, `expected_margin_dollars`, optional `expected_margin_rate`, `channel_cost_estimate`, `expected_net_revenue`, `confidence`, `explanation`, `model_version`, `run_id`, `created_at`

Current frontend note:

- the live UI now consumes `expected_margin_dollars`
- the live dashboard now exposes both `expected_net_revenue_today` and `expected_gross_revenue_today`
- optional `expected_margin_rate` can travel with adapter output without forcing every UI surface to widen immediately

### RulesTag

- `project_prefix`, `tag_id`, `item_id`, `location_id`, `category_code`, `tag_color`, `price`, `production_date`, `markdown_date`, `pull_date`, `barcode_payload`, `route`, `staff_override_allowed`

### RulesResultRecord

- `rules_result_id`, `item_id`, `intake_prediction_id`, `price_channel_prediction_id`, `final_route`, `route_explanation`, `warnings`, `tag`, `rules_version`, `created_at`

### EcommerceHandoff

- `status` (`pending_review` | `ready_for_handoff` | `suppressed`), `draft_title`, `draft_category`, `condition_note`, `labor_shipping_note`, optional `review_note`, optional `reviewed_at`, `created_at`, `updated_at`

This is an optional nested review artifact for `ProcessedItemRecord`, not a top-level `ecommerce_listings` collection. It exists only when an accepted item's final route remains `ecommerce_candidate`.

### ProcessedItemRecord

- `item_id`, `image_id`, `intake_prediction_id`, `price_channel_prediction_id`, `rules_result_id`, full snapshots for `intake_snapshot`, `price_channel_snapshot`, and `rules_result_snapshot`, `final_route`, optional `staff_override_route`, optional `staff_override_reason`, `category_code`, `category_label`, `recommended_price`, `tag_id`, `tag_color`, `barcode_payload`, `accepted_by`, `location_id`, `rdc_number`, `station_id`, optional `ecommerce_handoff`, `timestamp`, `created_at`, `updated_at`

Backend-connected public-demo flow note:

- `accepted_by` and `station_id` are required operator-attribution fields for accepted items in API mode
- `staff_override_reason` is required whenever `staff_override_route` changes the final route away from the rules result
- `ecommerce_handoff` is review-only downstream context and must not change routing, tag payloads, or pricing semantics on its own

### GaylordRecord

- `gaylord_id`, `rdc_number`, `location_id`, `category_code`, `category_label`, `date_opened`, `fullness_percent`, `status`, `qr_payload`, optional timestamps

### ModelRunRecord

- `run_id`, `model_name` (`intake` | `price_channel`), `model_version`, `input_count`, optional `output_count`, `status` (`running` | `completed` | `failed`), `started_at`, optional `completed_at`, optional `notes`, optional `error`

## Economics And Metrics

- `recommended_price`: suggested listing or shelf price for the recommended channel
- `expected_sell_through`: probability that the item sells within the chosen evaluation window
- `channel_cost_estimate`: optional per-route handling cost
- `expected_margin_dollars = recommended_price - channel_cost_estimate`
- `expected_margin_rate = expected_margin_dollars / recommended_price`
- `expected_net_revenue = expected_margin_dollars * expected_sell_through`

Documentation lock used in this reconciliation:

- canonical dashboard KPI is `expected_net_revenue_today = sum(expected_net_revenue for sale routes)`
- canonical secondary/debug metric is `expected_gross_revenue_today = sum(recommended_price * expected_sell_through for sale routes)`
- older gross-first revenue labels should be treated as deprecated ambiguous naming
- `route_breakdown` should use route codes such as `sales_floor` and `ecommerce_candidate`
- `category_breakdown` should use category codes such as `C`, `B`, and `S`
- pickup priority thresholds are `critical` when any open Gaylord is greater than 90, `high` greater than 80, `medium` greater than 60, and `low` otherwise
- landfill diversion remains a demo estimate unless a measured weight source exists

## Flow Expectations

### Current state

- the frontend is a browser demo with mock fixtures by default
- `frontend/src/services/dataService.ts` can optionally call a backend if `VITE_API_BASE_URL` is configured, but it falls back to local fixtures when those endpoints are absent
- `classifyItem`, `predictPriceChannel`, `rules/evaluate`, processed-item writes, and gaylord writes can now execute through the shared backend when configured
- the public demo-critical path should use that backend-connected mode; mock fallback is local resilience, not the canonical demo story
- backend persistence now exists for canonical prediction, rules, processed-item, gaylord, and model-run records
- `models/pricing/price_channel_adapter.py` emits the canonical price/channel records used by the backend
- `models/vision/vision_module.py::classify_image()` and `models/vision/intake_adapter.py` emit normalized classification records
- `/intake/classify` accepts seeded demo `image_id` values and backend-owned live capture `image_id` values, but it is still not an arbitrary browser-upload endpoint
- the browser-executed rules layer remains the fallback/mock implementation, not the locked long-term authority

### Target state

- the backend now sits behind `frontend/src/services/dataService.ts` for the implemented API paths
- the vision and pricing adapters should continue expanding so more requests can avoid demo-seeded bridges
- backend-owned rules execution is now the canonical source of truth for `RulesResultRecord`
- persisted records are now available as the source of truth for accepted items, Gaylord state, and dashboard metrics

Older docs reference names such as `run_intake_model.py` and `run_price_channel_model.py`.
Treat those names as illustrative placeholders until code exists.

## Open Decisions

1. Should `brand_signal` remain a string for near-term demo use, or become a structured object with confidence and source metadata?
2. Should accepted-item API responses always carry full snapshots, or should they return references plus expanded read models?
3. What sell-through evaluation window should the backend treat as canonical when it aggregates pricing KPIs?
