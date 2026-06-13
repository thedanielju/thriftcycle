# Important Schema

This note proposes a canonical schema that fits the repo's documented architecture while staying compatible with the current frontend concepts.

## Schema principles

1. Separate database identity from app identity.
2. Keep lineage explicit across images, predictions, rules results, and accepted items.
3. Do not overload one field with two economic meanings.
4. Keep route suggestion, route recommendation, and final route distinct.
5. Treat the frontend as a consumer of API contracts, not of raw Mongo internals.

## Identity and lineage

### Database-only ids

- `_id`
  - MongoDB-only internal primary key
  - should not be treated as the app's primary identifier

### App-facing ids

- `image_id`
  - image capture identifier
- `item_id`
  - item identifier linked to an image
- `prediction_id`
  - specific model output identifier
- `rules_result_id`
  - specific rules-layer output identifier
- `tag_id`
  - generated operational tag identifier
- `gaylord_id`
  - container identifier
- `run_id`
  - model-run identifier

## Core route semantics

These fields should stay distinct:

- `route_hint`
  - intake model first-pass suggestion
- `recommended_route`
  - price/channel model recommendation
- `final_route`
  - rules-layer decision after precedence and overrides
- `staff_override_route`
  - explicit human override if used

## Recommended canonical objects

### `DemoItem`

This can stay lightweight because it is only a demo selection object.

```ts
interface DemoItem {
  image_id: string;
  image_url: string;
  fine_class: string;
  category_code: CategoryCode;
  condition: Condition;
  brand_signal?: string;
  staff_note?: string;
}
```

### `IntakePredictionRecord`

```ts
interface IntakePredictionRecord {
  prediction_id: string;
  item_id: string;
  image_id: string;
  fine_class: string;
  category_code: CategoryCode;
  category_label: string;
  condition: Condition;
  route_hint: Route;
  confidence: number;
  missing_information: string[];
  model_version: string;
  run_id: string;
  created_at: string;
}
```

### `PriceChannelPredictionRecord`

```ts
interface PriceChannelPredictionRecord {
  prediction_id: string;
  item_id: string;
  recommended_route: Route;
  price_low: number;
  price_high: number;
  recommended_price: number;
  expected_sell_through: number;
  expected_margin_dollars: number;
  expected_margin_rate?: number;
  channel_cost_estimate?: number;
  expected_net_revenue?: number;
  confidence: number;
  explanation: string;
  model_version: string;
  run_id: string;
  created_at: string;
}
```

### `RulesTag`

```ts
interface RulesTag {
  project_prefix: string;
  tag_id: string;
  item_id: string;
  location_id: string;
  category_code: CategoryCode;
  tag_color: TagColor;
  price: number;
  production_date: string;
  markdown_date: string;
  pull_date: string;
  barcode_payload: string;
  route: Route;
  staff_override_allowed: boolean;
}
```

### `RulesResultRecord`

```ts
interface RulesResultRecord {
  rules_result_id: string;
  item_id: string;
  intake_prediction_id: string;
  price_channel_prediction_id: string;
  final_route: Route;
  route_explanation: string;
  warnings: string[];
  tag: RulesTag;
  rules_version: string;
  created_at: string;
}
```

### `ProcessedItemRecord`

This should match the persisted accepted-item concept, not just the current UI convenience object.

```ts
interface ProcessedItemRecord {
  item_id: string;
  image_id: string;
  image_url?: string;

  intake_prediction_id: string;
  price_channel_prediction_id: string;
  rules_result_id: string;

  intake_snapshot: IntakePredictionRecord;
  price_channel_snapshot: PriceChannelPredictionRecord;
  rules_result_snapshot: RulesResultRecord;

  final_route: Route;
  staff_override_route?: Route | null;
  staff_override_reason?: string | null;

  category_code: CategoryCode;
  category_label: string;
  recommended_price: number;
  tag_id: string;
  tag_color: TagColor;
  barcode_payload: string;

  accepted_by: string;
  location_id: string;
  rdc_number: string;
  station_id?: string;

  timestamp: string;
  created_at: string;
  updated_at: string;
}
```

### `GaylordRecord`

```ts
interface GaylordRecord {
  gaylord_id: string;
  rdc_number: string;
  location_id: string;
  category_code: CategoryCode;
  category_label: string;
  date_opened: string;
  fullness_percent: number;
  status: GaylordStatus;
  qr_payload: string;
  created_at?: string;
  updated_at?: string;
}
```

### `ModelRunRecord`

```ts
interface ModelRunRecord {
  run_id: string;
  model_name: "intake" | "price_channel";
  model_version: string;
  input_count: number;
  output_count?: number;
  status: "running" | "completed" | "failed";
  started_at: string;
  completed_at?: string;
  notes?: string;
  error?: string | null;
}
```

## Frontend view models vs persisted records

The app can still use smaller UI-facing objects, but those should be derived from canonical persisted records.

Recommended approach:

- API returns canonical records
- frontend derives compact view models for display
- frontend does not invent missing lineage fields

## Category mapping ownership

This still needs to be locked.

Two possible owners exist:

### Option A: intake model owns category mapping

Pros:

- simpler downstream contract
- one model output already contains Goodwill category code

Cons:

- model becomes responsible for more Goodwill-specific logic

### Option B: rules layer owns category mapping

Pros:

- category mapping stays deterministic and editable
- easier to adjust without retraining

Cons:

- intake contract changes if it no longer outputs `category_code`

Recommended direction:

- keep `fine_class` as the model output
- allow intake to also emit `category_code` for convenience
- treat rules layer as the final authority if there is disagreement

## `brand_signal` recommendation

Current shape is just a string.

Recommended near-term shape:

```ts
type BrandSignal = {
  raw_value: string;
  confidence?: number;
  source?: "staff" | "ocr" | "vision" | "lookup";
};
```

If the team does not want a structured object yet, keep the string in the API contract but document that it is a model feature, not a rules multiplier.
