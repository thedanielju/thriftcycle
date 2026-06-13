# Economics And Metrics

This note proposes clean definitions for price, margin, sell-through, and dashboard metrics.

## What margin should not mean

Margin should not mean:

- original MSRP
- donor-claimed value
- original retail value of the item when new

The repo does not currently have an MSRP field, and nothing in the implemented code computes margin from original retail value.

## Recommended economics definitions

### `recommended_price`

Meaning:

- the suggested listing or shelf price for the recommended channel

### `expected_sell_through`

Meaning:

- probability that the item sells within the chosen evaluation window

Open requirement:

- the evaluation window must be defined
- examples: within one week, by pull date, within five weeks

### `channel_cost_estimate`

Meaning:

- average route-specific handling cost

Examples:

- tagging and shelving labor
- e-commerce listing labor
- packaging and shipping cost
- testing/bench handling

### `expected_margin_dollars`

Meaning:

- per-sale contribution margin if the item sells

Recommended formula:

`expected_margin_dollars = recommended_price - channel_cost_estimate`

### `expected_margin_rate`

Meaning:

- normalized margin rate for comparison across items

Recommended formula:

`expected_margin_rate = expected_margin_dollars / recommended_price`

### `expected_net_revenue`

Meaning:

- expected contribution value before the sale is guaranteed

Recommended formula:

`expected_net_revenue = expected_margin_dollars * expected_sell_through`

This is the cleanest dashboard-facing value if the team wants one summary number.

## Recommended field policy

Do not overload one field.

Recommended contract:

- keep `expected_margin_dollars`
- optionally keep `expected_margin_rate`
- optionally add `channel_cost_estimate`
- optionally add `expected_net_revenue`

Do not keep a single `expected_margin` field that sometimes means a fraction and sometimes means dollars.

## If the team wants a minimal change

If the team wants the smallest contract change possible:

1. rename `expected_margin` to `expected_margin_dollars`
2. keep `recommended_price`
3. keep `expected_sell_through`
4. define dashboard revenue formulas explicitly

## Dashboard metric definitions

### `expected_net_revenue_today`

This is the locked primary dashboard KPI.

Canonical meaning:

- expected net contribution from today's processed items across sale channels

Canonical formula:

`sum(expected_net_revenue for sale routes)`

### `expected_gross_revenue_today`

This remains useful as a secondary/debug metric.

Canonical meaning:

- probability-weighted gross revenue from today's processed items across sale channels

Canonical formula:

`sum(recommended_price * expected_sell_through for sale routes)`

## Pickup priority

Recommended canonical thresholds:

- `critical` if any open Gaylord is greater than `90`
- `high` if any open Gaylord is greater than `80`
- `medium` if any open Gaylord is greater than `60`
- `low` otherwise

These thresholds match the documented flow note more closely than the current mock dashboard values.

## Route breakdown keys

Recommended canonical shape:

- `route_breakdown` should use route enum keys such as `sales_floor` and `ecommerce_candidate`

The UI should map route codes to labels.

Reason:

- route codes are stable identifiers
- labels are display strings
- storing labels in metric payloads makes internationalization and refactoring harder

## Category breakdown keys

Recommended canonical shape:

- `category_breakdown` should use category codes such as `C`, `B`, `S`

The UI should map codes to display labels.

## Landfill diversion estimate

Current meaning:

- a demo placeholder based on salvage/recycling item count times a constant

Recommended policy:

- keep it explicitly labeled as an estimate in demo mode
- avoid implying measured GGW item weights

## Practical recommendation for the frontend

If the frontend keeps the current three cards:

- `Price Band`
- `Recommended`
- `Margin`

then `Margin` should render only one normalized field:

- either `expected_margin_dollars`
- or `expected_margin_rate`

Do not keep fallback logic that guesses which one the field means.
