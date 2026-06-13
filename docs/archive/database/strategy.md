# Database Strategy

## Current Truth

ThriftCycle now has a shared backend and database implementation in this repo.

Current implemented runtime behavior:

- `frontend/src/services/dataService.ts` returns mock fixtures by default and can optionally call a backend through `VITE_API_BASE_URL` with graceful fallback.
- `frontend/src/services/rulesEngine.ts` still exists for mock fallback, but backend-owned canonical rules execution now exists in `backend/rules_engine.py`.
- `frontend/src/services/dashboardMetrics.ts` derives live metrics in browser memory.
- `frontend/src/App.tsx` still owns UI state locally, but create/update writes can now round-trip through backend endpoints before state is updated.
- `models/pricing/price_channel_adapter.py` now emits the canonical price/channel records used by backend persistence.
- `models/vision/vision_module.py::classify_image()` and `models/vision/intake_adapter.py` remain optional live integration paths while demo-seeded intake remains the default offline path.

Implemented in code:

- `backend/`
- FastAPI routes
- MongoDB client usage in runtime paths
- shared persistence for `demo_items`, `intake_predictions`, `price_channel_predictions`, `rules_results`, `processed_items`, `gaylords`, and `model_runs`

## Confirmed Direction

MongoDB remains the preferred persistence layer for the backend that now ships in this repo.

Why that direction still makes sense:

- item, prediction, tag, and accepted-item records are document-shaped
- model runs and lineage metadata fit append-oriented documents well
- a backend can expose the same stored records to the production UI and manager dashboard

This is a target architecture decision, not a claim about current runtime behavior.

## Boundary Rules

- The React frontend should continue to read through `frontend/src/services/dataService.ts`; it should not connect directly to MongoDB.
- The pricing and vision adapter outputs should be normalized through adapter modules before any persistence layer is added.
- The canonical rules owner should be the backend once that layer exists, even though the frontend hosts rules execution today.
- Backend-facing contracts should follow `database/unified_schema.md`, even though the current TypeScript runtime types are still thinner. Persisted records should keep lineage/version/timestamp fields mandatory even when UI models stay smaller.
- Mock fallback should remain available until a backend path is verified end to end.

## Canonical Record Families

The stable record families are:

- `item_images` or `demo_items` for image/capture metadata
- `intake_predictions`
- `price_channel_predictions`
- `rules_results`
- `processed_items`
- `gaylords`
- `model_runs`

Use app-facing identifiers such as:

- `image_id`
- `item_id`
- `prediction_id`
- `rules_result_id`
- `tag_id`
- `gaylord_id`
- `run_id`

Treat Mongo `_id` as backend-only metadata.
Treat those app-facing identifiers plus timestamps as mandatory on persisted/backend-facing records.

## Contract Expectations To Preserve

- Intake predictions are the first structured model output and should carry `fine_class`, `category_code`, `condition`, `route_hint`, and lineage metadata.
- Price/channel predictions should use explicit fields such as `expected_margin_dollars`, optional `expected_margin_rate`, `channel_cost_estimate`, and `expected_net_revenue`.
- The pricing adapter may emit advisory `recommended_route` values, but rules remain the authority for `final_route`.
- Rules results are the authority for `final_route`, tag payloads, and warnings.
- Dashboard payloads should use route/category codes, not display labels.
- Canonical dashboard KPI should be `expected_net_revenue_today`: `sum(expected_net_revenue)` for revenue routes.
- `expected_gross_revenue_today` should remain available as a secondary/debug metric: `sum(recommended_price * expected_sell_through)` for revenue routes.
- Canonical pickup thresholds should be `critical` when any open Gaylord is greater than 90, `high` greater than 80, `medium` greater than 60, and `low` otherwise.

## Minimal Integration Path

1. Keep the vision and pricing adapter output stable and versioned.
2. Expose those adapters through the smallest stable API or script boundary behind `dataService.ts`.
3. Move rules execution behind that same backend boundary so canonical `RulesResultRecord` ownership is no longer browser-only.
4. Persist canonical prediction and accepted-item records only after adapter output is stable.
5. Move Gaylord updates and dashboard aggregations behind the shared write path.
6. Keep browser mock fallback for local and demo use until the backend is proven.

The current frontend service boundary now uses these shapes first:

- `POST /intake/classify`
- `POST /price-channel/predict`
- `GET /gaylords`
- `GET /dashboard-metrics`
- `GET /demo-items`

## Planned-Only Items

Older docs in this repo mention concrete files such as:

- `backend/scripts/seed_mongo.py`
- `backend/scripts/run_intake_model.py`
- `backend/scripts/run_price_channel_model.py`

Those names are placeholders, not implemented repo assets. Future backend work may keep or rename them.

## What This Strategy Does Not Claim

This document does not claim that the repo currently:

- has a browser-native upload flow for real images
- has a fully model-driven Alex runtime path for every price-channel request
- has removed the frontend mock fallback path
- has already rolled the backend-ready Nginx config, frontend rebuild, and `systemd` service onto the public host

Those are still future integration steps.

## Handoff To Backend Work

When backend work starts, use this order of authority:

1. actual adapter and backend code
2. `README.md`
3. `merge-audit.md`
4. `database/unified_schema.md`
5. this strategy document
