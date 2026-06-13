# Dataset Provenance

The checked-in manifest at `datasets/manifest/open_license_demo_dataset.json` is the source of truth for demo item metadata and per-image provenance.

## Source policy

- Only open-license or clearly redistributable assets are allowed.
- This initial bundle uses Wikimedia Commons file pages with Public Domain, CC0, CC BY, or CC BY-SA licenses.
- Raw downloads and normalized local assets stay out of git.

## Attribution workflow

- Each manifest entry includes the Commons file title, author/artist, description page, original asset URL, and expected license.
- `datasets/scripts/materialize_demo_dataset.py` re-fetches live Commons metadata and writes `datasets/materialized/demo-provenance.json` so the local demo bundle carries attribution details alongside the generated JPEGs.
- If the image set is redistributed outside the judged demo environment, carry forward the attribution and license obligations from that provenance report.

## Current source bundle

The current bundle covers these item classes with Commons-hosted assets:

- `demo-01`: winter jacket
- `demo-02`: t-shirt
- `demo-03`: bed sheet
- `demo-04`: hardcover book
- `demo-05`: running shoes
- `demo-06`: damaged toaster
- `demo-07`: jeans
- `demo-08`: glass vase
- `demo-09`: towel
- `demo-10`: children's books
- `demo-11`: broken laptop
- `demo-12`: plastic bags
- `demo-13`: glass bowl
- `demo-14`: broken storage tote
- `demo-15`: cardboard box
- `demo-16`: water-damaged textbook
