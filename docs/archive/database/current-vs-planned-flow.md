# Current Vs Planned Flow

This note separates what the repo actually does today from the more complete architecture described in the docs.

## Current implemented flow

The current app is a browser-first demo with mock data and a frontend-hosted rules layer.

### Runtime sequence

1. The user selects a demo item.
2. `classifyItem(image_id)` returns a mocked `IntakePrediction`.
3. `predictPriceChannel({ item_id, fine_class, category_code, condition, route_hint, brand_signal })` returns a mocked `PriceChannelPrediction`.
4. `applyRules(intake, priceChannel)` runs in the frontend and produces:
   - final route
   - route explanation
   - warnings
   - generated tag metadata
5. Accepting the item creates an in-memory `ProcessedItem`.
6. Matching Gaylord fullness is bumped locally.
7. Dashboard metrics are recomputed locally.

### Current source of truth

Current source of truth is split across mock fixtures and client-side state:

- demo items
- intake predictions
- price/channel predictions
- Gaylords
- derived dashboard metrics

### Current persistence

There is now a real persistence path when the API boundary is configured.

- FastAPI routes exist in `backend/main.py`
- Mongo-backed reads and writes exist in `backend/repository.py`
- item acceptance can persist `processed_items`, `rules_results`, and Gaylord updates
- browser mock fallback still remains the default local/demo path when no API base URL is configured

## Backend-backed flow

The repo now implements a slimmer but real MongoDB + API flow behind the existing frontend seam.

### Implemented API sequence

1. `GET /demo-items` returns demo image metadata.
2. `POST /intake/classify` writes or returns an intake prediction record.
3. `POST /price-channel/predict` writes or returns a price/channel prediction record.
4. `POST /rules/evaluate` evaluates deterministic rules for an intake + price payload.
5. `POST /processed-items` stores the accepted item, persists a rules result, and updates matching Gaylord fullness.
6. `GET /dashboard-metrics` aggregates from stored processed items and Gaylords.

### Backend source of truth

When the API path is in use, the backend database is the source of truth for persisted records.

Records are expected for:

- item images
- intake predictions
- price/channel predictions
- rules results
- processed items
- Gaylords
- model runs

## Important boundary differences

### Current rules boundary

Today the rules layer is hosted in the frontend, but it is already shaped as a deterministic module rather than a view concern.

- easy for demo iteration
- no backend dependency for route/tag behavior
- rules metadata now exists in the runtime shape

### Planned rules boundary

The target architecture is backend-owned canonical rules execution with durable records and lineage.

- stable accepted records
- historical auditability
- consistent tag generation outside the browser

### Current dashboard boundary

Today the dashboard mixes:

- precomputed mock dashboard data
- locally recomputed metrics after processing items

### Planned dashboard boundary

The docs expect dashboard metrics to be computed from stored backend records.

## What is stable across both versions

These concepts are stable in both the current code and the planned architecture:

- `image_id` identifies the image/capture
- `item_id` identifies the item
- intake classification happens before price/channel prediction
- final route is decided after model outputs
- generated tag metadata is a core product surface
- Gaylord fullness and routing should feed the manager dashboard

## What is not yet stable

These details are still drifting:

- exact economics field definitions
- dashboard aggregation formulas
- whether category mapping belongs to the intake model or the rules layer
- how much prediction lineage metadata should be returned to the frontend
- whether `brand_signal` is just a string hint or a real model feature

Documentation assumptions currently locked:

- canonical dashboard KPI is `expected_net_revenue_today`
- canonical secondary/debug metric is `expected_gross_revenue_today`
- canonical `route_breakdown` uses route enum keys
- canonical pickup thresholds are `> 90`, `> 80`, `> 60`
- canonical persisted contracts use explicit margin fields
- canonical persisted contracts require lineage identifiers even if smaller UI models do not surface all of them
