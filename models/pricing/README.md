# Pricing Economics Adapter

This directory currently provides the pricing-economics support layer used by the shipped backend.

Tracked files of interest:

- `price_channel_adapter.py`: canonical normalization into the repo's `PriceChannelPrediction`-style contract
- `pricing_support.py`: shared support utilities such as run-id and timestamp helpers
- `data/demo_listings.csv`: demo-shaped listing history data kept for local experimentation/reference

The backend imports the adapter directly from `backend/services.py` and uses it to normalize seeded or deterministic pricing output into canonical fields such as:

- `recommended_price`
- `price_low`
- `price_high`
- `expected_sell_through`
- `expected_margin_dollars`
- `expected_margin_rate`
- `channel_cost_estimate`
- `expected_net_revenue`
- `prediction_id`
- `run_id`
- `created_at`

## Operational constraints

- The pricing model predicts pricing economics and sell-through; it does not own final route authority.
- Any `recommended_route` field in canonical output is caller-supplied and should come from the rules layer.
- Predictions should remain deterministic and robust to missing optional fields for demo reliability.
- When wired through the shared backend, the canonical endpoint is `POST /price-channel/predict`.

## Quick reference

Read the adapter entrypoint:

```bash
cd /path/to/thriftcycle/models/pricing
sed -n '1,220p' price_channel_adapter.py
```

Inspect the demo listing-history data:

```bash
cd /path/to/thriftcycle/models/pricing
head data/demo_listings.csv
```

Install the local Python dependencies for experimentation:

```bash
cd /path/to/thriftcycle/models/pricing
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

## Current scope

- This directory no longer ships the older standalone pricing CLI/runtime utilities that some historical docs referenced.
- If those scripts are reintroduced later, document them separately and keep this README aligned with the tracked tree.
- For current implementation behavior, prefer the repo root README plus the tracked files in this directory over older historical references.
