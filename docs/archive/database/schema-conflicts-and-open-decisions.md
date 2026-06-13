# Schema Conflicts And Open Decisions

This note tracks the current contract drift between docs, mock data, and implemented frontend code.

## High-priority conflicts

### 1. `expected_margin` has two meanings

Current drift:

- some docs and mock examples use values like `0.62`
- other docs use values like `18.50`
- the frontend tries to guess which meaning applies

Why it matters:

- economics are not trustworthy if one field can mean either a rate or dollars
- UI output depends on ad hoc interpretation

Recommended fix:

- replace with `expected_margin_dollars`
- optionally add `expected_margin_rate`

Status:

- documentation locked; implementation pending

### 2. Dashboard KPI naming and formulas drifted

Current drift:

- older docs used `expected_revenue_today` for probability-weighted gross revenue
- the locked production direction makes `expected_net_revenue_today` the primary KPI
- `expected_gross_revenue_today` remains a useful secondary/debug metric

Why it matters:

- the manager dashboard should not mix gross and net contribution under one name

Recommended fix:

- name both metrics explicitly
- keep `expected_net_revenue_today` primary
- keep `expected_gross_revenue_today` secondary

Status:

- locked and implemented in the frontend dashboard contract

### 3. pickup priority thresholds differ

Current drift:

- one path uses `> 90`, `> 80`, `> 60`
- one path uses `>= 90`, `>= 75`, `>= 50`

Why it matters:

- the same Gaylord fullness can show different priority in different modes

Recommended fix:

- adopt one threshold table and use it everywhere

Status:

- documentation locked to `> 90`, `> 80`, `> 60`; implementation pending

### 4. prediction lineage fields exist in docs but not in frontend contracts

Missing or inconsistent on the TS side:

- `prediction_id`
- `run_id`
- `created_at`
- `rules_result_id`
- `rules_version`

Why it matters:

- reruns, auditability, and historical comparison become harder
- the documented backend architecture cannot map cleanly to the current TS interfaces

Recommended fix:

- add canonical record types for backend payloads
- let view models be derived from them

Status:

- locked for persisted/backend-facing contracts; UI models may remain thinner

### 5. `ProcessedItem` in TypeScript is much thinner than documented `processed_items`

Current TS object mostly contains:

- `demo_item`
- `intake`
- `price_channel`
- `rules_result`
- `timestamp`

Documented backend record also expects:

- `image_id`
- lineage ids
- snapshots
- `final_route`
- override fields
- `accepted_by`
- `location_id`
- `rdc_number`
- `station_id`
- tag summary fields

Why it matters:

- integration will require either widening the frontend type or creating separate API record types

Recommended fix:

- distinguish UI convenience shape from persisted record shape

Status:

- not locked

## Medium-priority conflicts

### 6. `brand_signal` exists in the contract but is a no-op in the current mock service

Current drift:

- `brand_signal` is passed into the price/channel predictor call
- mock lookup ignores it and keys only on `item_id`

Why it matters:

- the UI implies that brand affects pricing/routing
- the current demo behavior does not prove that

Recommended fix:

- either make it a real feature
- or clearly mark it as placeholder input

Status:

- placeholder

### 7. ownership of category mapping is unclear

Current drift:

- the docs describe category mapping as part of the rules layer
- the intake prediction contract already includes `category_code`
- `mapCategoryCode(...)` exists in the rules engine but is not used in the actual flow

Why it matters:

- unclear ownership makes future changes harder
- a mismatch between intake category and rules category has no defined resolution path

Recommended fix:

- decide final owner
- recommended: rules layer is final authority if disagreement exists

Status:

- open decision

### 8. route breakdown payload shape is inconsistent

Current drift:

- one path stores route labels in the breakdown
- another path stores route codes

Why it matters:

- charts become more fragile
- payloads mix presentation with data

Recommended fix:

- always store route codes
- convert to labels in the UI

Status:

- documentation locked to route codes; implementation pending

## Lower-priority but important drift

### 9. `_id` is documented, but intentionally absent from frontend contracts

This is acceptable if the API strips raw Mongo identifiers from frontend responses.

What should be avoided:

- letting `_id` become the frontend's primary identity field by accident

Recommended fix:

- keep `_id` backend-only unless there is a clear API need

### 10. live-mode capture fields are documented but not part of the current implemented UI

Documented but not implemented end to end:

- `location_id`
- `rdc_number` during image capture
- `station_id`
- `captured_by`
- uploaded file flow

This is expected given the demo state, but it should be treated as planned architecture, not current behavior.

## Decisions worth locking soon

### Economics

- What sell-through time window should the backend treat as canonical when it aggregates pricing KPIs?
- Should e-commerce costs be modeled more explicitly than the current per-route `channel_cost_estimate` field?

### Identity and lineage

- Should accepted items always store snapshots plus references?

### Category ownership

- Does the intake model own `category_code`, or does the rules layer finalize it?

### Brand handling

- Is `brand_signal` a simple free-text input, or should it become structured?

### Dashboard standardization

- Should all dashboard payload keys remain machine-readable enums/codes?
