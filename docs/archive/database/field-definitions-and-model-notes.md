# Georgehacks Field Definitions And Model Notes

This note captures the current understanding of the core identifiers, model inputs, and economic fields in the repo. It separates:

- what the current frontend code actually does
- what the docs say the intended backend/data model is
- what is still inconsistent or unresolved

## End-to-end flow

Current implemented runtime flow in the frontend:

1. A demo item is selected.
2. `classifyItem(image_id)` returns an `IntakePrediction`.
3. `predictPriceChannel({ item_id, fine_class, category_code, condition, route_hint, brand_signal })` returns a `PriceChannelPrediction`.
4. `applyRules(intake, priceChannel)` produces a `RulesResult` with final route and generated tag metadata.
5. Accepting the item creates a `ProcessedItem`, bumps Gaylord fullness for the matching category, and recomputes dashboard metrics.

Planned backend/data flow from the docs:

1. `POST /images` creates an `image_id` and stores image metadata.
2. Intake model writes `intake_predictions`.
3. Price/channel model writes `price_channel_predictions`.
4. Rules layer writes `rules_results`.
5. Accepted items are stored in `processed_items`.
6. Dashboard metrics aggregate from `processed_items` and `gaylords`.

Important distinction:

- The frontend mock flow is implemented now.
- The Mongo/FastAPI flow is documented, but not implemented in this repo.

## Field definitions

### `rdc_num`

`rdc_num` does not exist in the repo.

The repo consistently uses `rdc_number`.

Meaning:

- a Goodwill site/container provenance number
- attached to Gaylords, image intake metadata, and processed items
- not an item identifier

Operationally it answers "which RDC/location stream did this come from?"

### `rdc_number`

Meaning:

- the RDC identifier used for container intake and later provenance
- example value in docs and mocks: `014`

It appears in:

- image intake metadata
- Gaylord records
- processed-item lineage
- dashboard filtering/query plans

It is a facility/process identifier, not a unique item key.

### `_id`

Meaning:

- MongoDB document primary key
- internal database identity
- expected type: `ObjectId`

How it differs from `image_id`:

- `_id` is database-native and collection-local
- `image_id` is app-facing and shared across systems

Examples:

- one `item_images` document would have its own `_id`
- that same document would also carry an `image_id` used by APIs and models

Current state:

- `_id` only exists in the documentation
- the current frontend code does not use it

### `image_id`

Meaning:

- stable app-level identifier for an image or image capture

Current demo examples:

- `demo-01`
- `demo-05`

Planned live examples:

- `img-20260418-014-000123`

Role:

- primary lookup key for intake classification
- bridge between image metadata and later item/model records

### `item_id`

Meaning:

- stable app-level identifier for the item derived from or linked to an image

Examples:

- `item-demo-01`
- `item-img-20260418-014-000123`

Role:

- ties together intake prediction, price/channel prediction, rules result, and processed item record

### `prediction_id`

Meaning:

- unique identifier for one specific model output document

There are two documented flavors:

- intake prediction id
- price/channel prediction id

Why it exists:

- one item can have multiple predictions across runs or model versions
- `prediction_id` identifies a specific model output instance
- `item_id` identifies the underlying item

Current state:

- documented in `flowchart.md`
- not present in the current TypeScript interfaces or UI

### `fine_class`

Meaning:

- the fine-grained item label from the intake classifier

Examples in the repo:

- `winter jacket`
- `t-shirt`
- `hardcover`
- `sneakers`
- `toaster`

Role:

- more specific than `category_code`
- feeds price/channel logic
- feeds category mapping
- supports route reasoning and explanation

Practical interpretation:

- `fine_class` answers "what exactly is this?"
- `category_code` answers "which Goodwill commodity bucket does it belong to?"

### `brand_signal`

Meaning:

- optional brand/value cue
- examples: `Patagonia`, `Nike`, `Levi's`

Conceptual role:

- input feature for the price/channel model
- not the final decision by itself

What it is not:

- not a multiplier in the current code
- not a separate implemented model
- not currently a rules-layer field

Current code behavior:

- passed from the selected demo item into `predictPriceChannel(...)`
- ignored by the mock data service, because the mock service only looks up by `item_id`

So today:

- it exists in the contract
- it has no actual behavioral effect in the frontend demo

Recommended future interpretation:

- treat it as a model feature
- possibly normalize it into `brand_tier`, `brand_score`, or `brand_confidence`
- avoid making it an implicit hardcoded multiplier

### `route_hint`

Meaning:

- first-pass route suggestion from the intake classifier

Examples:

- `sales_floor`
- `ecommerce_candidate`
- `textile_salvage`
- `special_handling`

Important:

- it is not the final route

The rules layer uses it as a fallback after:

1. safety rules
2. damaged-item material recovery rules
3. a sufficiently confident price/channel recommendation

So `route_hint` means:

- "the intake model thinks this is the likely route"

It does not mean:

- "this is the route that will definitely be used"

### `rule tag`

There is no field literally named `rule_tag` in the repo.

The likely intended meaning is:

- the generated tag inside `RulesResult.tag`

That object is the Goodwill-style tag produced after the rules layer decides the final route.

It contains:

- `tag_id`
- `tag_color`
- `price`
- `production_date`
- `markdown_date`
- `pull_date`
- `barcode_payload`
- `route`
- `staff_override_allowed`

So the clean interpretation is:

- "rule tag" = the generated operational tag produced by the rules layer

## How routing actually works

The rules layer is the Goodwill-specific decision layer between model outputs and the final operational action.

High-level precedence:

1. `unsafe_unknown` routes to `special_handling`
2. damaged cloth/linens route to `textile_salvage`
3. damaged books route to `book_salvage`
4. damaged electronics route to `electronics_recycling`
5. damaged misc may follow a material-recovery route
6. otherwise a confident price/channel recommendation is used
7. otherwise fall back to `route_hint`
8. otherwise default to `sales_floor`
9. final fallback is `reprocess`

This matters because:

- the intake model suggests
- the price/channel model recommends
- the rules layer decides

## Model update / retraining plan

### Do we plan to retrain or update models with historical POS/e-commerce data?

Yes, in the intended architecture.

The docs are explicit that the price/channel model is supposed to learn from historical Goodwill-shaped outcomes such as:

- POS sell-through
- e-commerce prices and outcomes
- salvage/recycling outcomes
- location/store context
- category and tag/date context

### Which model should use that data?

Primarily Model 2, the price/channel predictor.

Reason:

- POS and e-commerce history tell the system about value and best channel
- they do not directly supervise image recognition nearly as well

Model 1, the intake classifier, should be improved mainly from:

- corrected labels
- staff overrides
- accepted final category/fine-class decisions
- reviewed item-level examples

### How should retraining work?

Best future shape:

1. record accepted item features and model outputs
2. join those records to downstream outcomes
3. build a training set for route, price band, sell-through, and margin
4. retrain periodically
5. keep model versions explicit
6. preserve historical predictions instead of rewriting them

What not to do:

- blind self-training on model outputs with no human correction
- claiming the current hackathon demo already has production-grade retraining

### Should this be done?

Yes, but with constraints:

- human-reviewed corrections matter
- GGW-specific deployment data should drive local tuning
- historical records should preserve lineage across model versions

## What margin means right now

### Current frontend meaning

On the current frontend, `margin` is whatever `price_channel.expected_margin` means when rendered in the Route Recommendation card.

The UI logic is:

- if `expected_margin <= 1`, treat it like a rate and multiply by `recommended_price`
- otherwise treat it like a direct dollar amount

That means the UI is trying to support two incompatible definitions at once.

### Is it based on MSRP or original retail value?

No.

There is no MSRP field or original retail value field in the repo.

Nothing in the current implementation calculates margin from:

- original MSRP
- original retail value
- donor-claimed value

### Why this is inconsistent

The repo uses two different meanings for `expected_margin`:

1. Some docs and mock data use it like a fraction or margin rate, for example `0.62`
2. Other docs use it like a dollar value, for example `18.50`

So the current state is:

- the frontend displays a margin number
- the underlying economic definition is not normalized

### What margin should probably mean

The cleanest future definition is:

- expected contribution margin in dollars for the recommended channel

For example:

- expected sale price
- minus expected handling/listing/processing/shipping costs
- times sell-through expectation if using expected-value framing

If a rate is also needed, it should be a separate field such as:

- `expected_margin_rate`

Recommended normalization:

- `expected_margin_dollars`
- `expected_margin_rate`
- `expected_net_revenue`

Pick one and do not overload one field with both meanings.

## Current mismatches that should be fixed later

### `expected_margin` is overloaded

This is the biggest contract issue.

- some places treat it as a percentage/rate
- some places treat it as a dollar amount

This should be normalized before the backend/model integration becomes real.

### `prediction_id` exists in docs but not TS contracts

The documented backend architecture uses it, but the frontend contracts do not.

If the app is going to preserve multiple runs and lineage, this should eventually be added to the TS side.

### `brand_signal` exists in the contract but does nothing in the current mock service

It should either:

- become a real feature in the predictor
- or be removed from the active contract until it is real

### `_id` is documented but intentionally absent from the frontend

That is fine if the backend strips database internals from API responses.

If returned to the frontend later, it should be treated as backend metadata, not the app's primary identity field.

## Practical takeaways

- Use `rdc_number`, not `rdc_num`.
- Treat `_id` as Mongo-only internal identity.
- Treat `image_id` as the image-level public key.
- Treat `item_id` as the item-level public key.
- Treat `prediction_id` as the unique id for a specific model output instance.
- Treat `fine_class` as the detailed classifier label.
- Treat `brand_signal` as a future model feature, not a rules multiplier.
- Treat `route_hint` as an intake suggestion, not a final route.
- Treat the generated rules-layer tag as the likely meaning of "rule tag."
- Do not describe current `margin` as MSRP-based.
- Normalize `expected_margin` before calling the economics settled.
