# Demo Dataset Pipeline

This repo ships the demo-item metadata in a checked-in manifest and keeps the raw source files plus materialized image assets local-only.

## Layout

- `manifest/open_license_demo_dataset.json`: versioned seed manifest for demo items, intake outputs, price-channel outputs, and source provenance.
- `scripts/materialize_demo_dataset.py`: downloads the referenced open-license source files, normalizes them into server-friendly JPEG assets, and writes a local provenance report.
- `requirements.txt`: optional Python dependencies for the materializer only.
- `materialized/`: ignored local output directory for generated demo assets and provenance reports.
- `raw/`: ignored scratch space if future curation needs unmodified source downloads.

## Materialization

```bash
python3 -m pip install -r datasets/requirements.txt
python3 datasets/scripts/materialize_demo_dataset.py
```

Generated files land in:

- `datasets/materialized/demo-assets/*.jpg`
- `datasets/materialized/demo-provenance.json`

The backend serves those images from the same-origin `/demo-assets/*` path.

## Backend Integration

- `backend/demo_data.py` loads `manifest/open_license_demo_dataset.json`.
- `backend/repository.py::seed_demo_data()` seeds Mongo from that manifest instead of hard-coded placeholders.
- `backend/main.py` mounts `datasets/materialized/demo-assets` as public static files.

## Hosting

On the Ubuntu host, run the materializer in the repo checkout before starting or reseeding the backend. `deploy/hosting.md` is the deployment truth for that flow.

## Future Intake Seam

The public API still revolves around `image_id` plus `image_url`, so phone ingestion can later create real item/image records without changing the demo-item, intake-prediction, or price-channel response schema.
