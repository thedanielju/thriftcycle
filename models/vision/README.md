# Vision Module

`vision_module.py` is the low-level Google Cloud Vision wrapper plus label/category heuristics.
It is not a full intake pipeline by itself.

`intake_adapter.py` is the stable surface for this repo.
It normalizes the vision module's raw Vision output into a deterministic JSON record with:

- `image_id`
- `fine_class`
- `category_code`
- `category_label`
- `confidence`
- `brand_signal`
- `labels`
- `missing_information`
- `model_version`
- lineage fields (`prediction_id`, `run_id`, `created_at`)

The adapter stays truthful about current scope:

- it does not infer condition
- it does not own final routing policy
- it does not require live cloud credentials for automated tests
- it emits vision-owned lineage (`image_id`, `prediction_id`, `run_id`, `created_at`) and leaves downstream `item_id`, `rules_result_id`, and `tag_id` ownership to later persistence layers

## Operational constraints

- Keep the vision module deterministic for demo reliability; known/demo items should always have stable outputs.
- Keep tests offline by default; live Google Vision runs stay opt-in smoke checks only.
- Do not widen the vision module into route or condition authority; that remains outside this module.
- When used via the shared backend, intake requests follow `POST /intake/classify` with `image_id` payloads.

## Local Usage

Run the normalized adapter:

```bash
cd /path/to/thriftcycle/models/vision
python3 intake_adapter.py path/to/image.jpg
```

Write the normalized payload to disk:

```bash
python3 intake_adapter.py path/to/image.jpg --output artifacts/classification.json
```

Validate the local Google Vision credential path without printing secret contents:

```bash
cd /path/to/thriftcycle/models/vision
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/google-vision-service-account.json
python3 vision_module.py --validate-credentials
```

On Linux hosts, point the variable at the host-local path instead, for example
`/path/to/google-vision-service-account.json` or a root-managed path such as
`/etc/thriftcycle/google-vision-service-account.json`.

Run an optional live smoke classification against a real image:

```bash
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/google-vision-service-account.json
python3 vision_module.py --smoke-image path/to/image.jpg
```

## Test Strategy

The normal automated path is offline:

- `run_vision()` is covered with demo predictions and monkeypatched Vision helpers
- credential validation is covered with mocked google-auth loading
- `intake_adapter.py` is covered with mocked `run_vision()` responses
- no test requires `GOOGLE_APPLICATION_CREDENTIALS`

Optional live integration exists, but it is opt-in rather than part of default CI:

```bash
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/google-vision-service-account.json
VISION_RUN_LIVE=1 VISION_LIVE_TEST_IMAGE=path/to/image.jpg pytest tests/test_vision_module.py -k live_google_vision_smoke
```
