# ThriftCycle

> A Goodwill-native operations demo that connects production-station intake, routing, tag metadata, and manager forecasting.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
Built for George Hacks 2026 · Track 3 · Problem Statement 4

## Why this matters

Goodwill of Greater Washington already has real intake, production, tagging, e-commerce, salvage, recycling, and transportation workflows. The missing layer is early operational visibility: staff make category, route, and pricing decisions before downstream POS and e-commerce systems can explain what happened. ThriftCycle starts where Goodwill's process is already structured, turns intake into Goodwill-style routing and tag metadata, and gives managers earlier signals for throughput, pickup pressure, and downstream channel mix.

## Demo

Live demo: `https://thriftcycle.tech`

Current judged golden path:

1. Start a Production Station session and confirm the app is in live backend mode.
2. Choose a prepared demo item or connect an iPhone capture session through the same-origin `/capture/<session_id>?token=...` route.
3. Let the app classify the item by `image_id`, predict price/channel, apply the deterministic rules layer, and render a Goodwill-style tag preview.
4. Accept the item and watch the Manager Dashboard update Gaylord fullness, route mix, throughput, and expected net revenue.

This repo does not currently ship a checked-in demo GIF or video file. The live site and the documented golden path above are the canonical demo surface.

## Features

- [x] Backend-connected production-station flow for seeded demo items and live iPhone captures.
- [x] Deterministic rules layer that turns intake plus price/channel output into a final route, tag color, markdown date, pull date, and barcode payload.
- [x] Manager dashboard with route breakdown, category breakdown, pickup priority, expected net revenue, and recent item history.
- [x] Gaylord/container tracking with creation, fullness updates, and QR-style payload fields.
- [x] Same-origin `/api` and `/capture/*` deployment shape for the hosted public demo.
- [x] Reproducible demo dataset manifest with per-image provenance and a materialization script.
- [ ] Browser-native arbitrary image upload from desktop directly into the vision adapter; the public API still revolves around known `image_id` values.
- [ ] Direct POS or live marketplace integrations; the current product stops at Goodwill-style metadata and e-commerce handoff review.

Unchecked items are intentionally not shipped yet.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 19, TypeScript 6, Vite 8 | Fast iteration for a browser-first demo with a strong operator workflow UI |
| UI | Tailwind CSS 4, Radix primitives, Recharts, `qrcode` | Accessible interaction primitives, charting, and same-origin mobile capture QR handoff |
| Backend | FastAPI, Uvicorn, Pydantic 2 | Small, explicit JSON API for demo items, classification, rules, capture sessions, and dashboard metrics |
| Data | MongoDB Atlas via PyMongo | Persistent demo records for processed items, capture sessions, Gaylords, and dashboard aggregation |
| AI / Models | Google Vision intake adapter, pricing adapter, deterministic rules layer | Vision/category normalization, pricing economics normalization, and explicit route/tag authority |
| Assets / Data | Wikimedia Commons-sourced demo image bundle, repo-owned manifest and materializer | Reproducible demo assets with provenance and licensing details |
| Hosting | Nginx + systemd on a Linux host, same-origin `/api` and `/demo-assets` | Keeps the public demo simple and avoids unnecessary CORS complexity |

Primary dependency versions are recorded in [`frontend/package-lock.json`](./frontend/package-lock.json), [`backend/requirements.txt`](./backend/requirements.txt), and [`backend/requirements-dev.txt`](./backend/requirements-dev.txt).

## Setup

Prerequisites:

- Node `>=20`
- Python `>=3.12`
- A MongoDB connection string for backend persistence
- Optional Google Cloud Vision credentials for live iPhone capture classification

### 1. Clone and install dependencies

```bash
git clone <repository-url> thriftcycle
cd thriftcycle

python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r backend/requirements.txt
python3 -m pip install -r datasets/requirements.txt

npm --prefix frontend ci
```

### 2. Create local environment values

```bash
cp .env.example .env
```

Populate at least:

- `MONGODB_URI`
- `MONGODB_DB_NAME`
- `BACKEND_API_KEY`

Optional:

- `GOOGLE_APPLICATION_CREDENTIALS` for live vision classification
- `VITE_API_BASE_URL` and `VITE_BACKEND_API_KEY` if you want to export frontend values from the same shell

If `GOOGLE_APPLICATION_CREDENTIALS` is unavailable, live iPhone captures still land in the station and fall back to local demo-asset matching before finally degrading to a generic manual-review intake record.

### 3. Materialize the demo dataset

```bash
. .venv/bin/activate
python3 datasets/scripts/materialize_demo_dataset.py
```

This creates local demo assets under `datasets/materialized/demo-assets/` and a local provenance report at `datasets/materialized/demo-provenance.json`. The image set is reproducible and safe to share within the license bounds documented in [`datasets/PROVENANCE.md`](./datasets/PROVENANCE.md).

### 4. Run the backend

```bash
. .venv/bin/activate
set -a
source .env
set +a
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

### 5. Run the frontend

In a second terminal:

```bash
cd thriftcycle
set -a
source .env
set +a
VITE_API_BASE_URL="${VITE_API_BASE_URL:-http://127.0.0.1:8000}" \
VITE_BACKEND_API_KEY="${VITE_BACKEND_API_KEY:-$BACKEND_API_KEY}" \
npm --prefix frontend run dev
```

Open the local URL printed by Vite, usually `http://127.0.0.1:5173`.

### 6. Verify the shipped frontend surface

```bash
npm --prefix frontend run lint
npm --prefix frontend run build
```

```bash
python -m pytest backend/tests -q
```

Backend integration tests exist under `backend/tests/`. The default public test path uses `memory://test` and does not require MongoDB Atlas credentials.

## Usage

The canonical workflow is Goodwill production first, not donor-first:

1. Start a station session in Production Station with a short operator alias.
2. Select a prepared demo item from the numbered grid, or join the iPhone companion route through the QR code and send a live capture into the queue.
3. Review the intake prediction, pricing/channel output, final deterministic route, and generated Goodwill-style tag preview.
4. Accept the item with or without a constrained override. The app persists the processed item record with station attribution and tag metadata.
5. Switch to the Manager Dashboard to review updated throughput, route mix, expected net revenue, container readiness, and pickup pressure.
6. Use Gaylord Intake to create or update category containers without leaving the core operational vocabulary.

Important runtime notes:

- If `VITE_API_BASE_URL` is omitted, the frontend falls back to local mock data by design.
- `/intake/classify` accepts known demo `image_id` values and backend-owned live capture `image_id` values; it does not accept arbitrary browser file paths.
- `ecommerce_candidate` remains a review handoff, not a live marketplace publish flow.

## Scope

The current scope intentionally stops short of direct POS integration, live marketplace publishing, and arbitrary desktop image uploads.

## Architecture

```text
[ Production Station / Manager Dashboard / Gaylord Intake ]
                        |
                        v
          [ frontend/src/services/dataService.ts ]
                        |
                        v
      [ FastAPI backend: intake, capture, pricing, rules, metrics ]
           |                  |                   |
           |                  |                   |
           v                  v                   v
 [ vision adapter ]      [ pricing adapter ] [ Deterministic rules engine ]
           \                  |                   /
            \                 |                  /
             ---------------- v -----------------
                  [ MongoDB + demo dataset manifest ]
```

Key component boundaries:

- [`frontend/`](./frontend) contains the operator and manager interfaces.
- [`backend/`](./backend) owns API contracts, persistence, capture sessions, and canonical rule execution.
- [`models/vision/`](./models/vision) normalizes image classification into intake-friendly output.
- [`models/pricing/`](./models/pricing) normalizes pricing economics into the canonical price/channel contract.
- [`datasets/`](./datasets) owns the reproducible demo manifest, materializer, and provenance pipeline.
- [`deploy/`](./deploy) contains the Nginx, systemd, and host deployment artifacts for `thriftcycle.tech`.

## Attribution

**Open-source dependencies.** Full dependency versions are committed in [`frontend/package-lock.json`](./frontend/package-lock.json) and the backend requirements files. The repo is intentionally limited to standard permissive OSS dependencies and public documentation references.

**Adapted code.** The repo scaffolding follows standard community templates. No shipped runtime source file is copied from an external tutorial or third-party codebase.

**AI tools used during the build.**

- OpenAI Codex was used for repository auditing and documentation drafting.

**Datasets and assets.**

- Demo image assets are sourced from Wikimedia Commons entries listed in [`datasets/manifest/open_license_demo_dataset.json`](./datasets/manifest/open_license_demo_dataset.json).
- Asset provenance and license obligations are documented in [`datasets/PROVENANCE.md`](./datasets/PROVENANCE.md).
- The reference listing-history file at [`models/pricing/data/demo_listings.csv`](./models/pricing/data/demo_listings.csv) is demo-shaped local experimentation data, not a claim of production GGW training data.

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md). Issues and pull requests are welcome.

## License

MIT, see [`LICENSE`](./LICENSE).

## Team

| Name | Role | Contact |
|---|---|---|
| Daniel Ju | Project direction, Goodwill rules/data layer, frontend/backend integration, pitch, deployment documentation | GitHub Issues on this repo |
| Liam Quinn | Intake classification collaboration and backend/model support | GitHub Issues on this repo |
