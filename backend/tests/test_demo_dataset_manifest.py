from __future__ import annotations

from uuid import uuid4

from fastapi.testclient import TestClient

from backend.config import BackendSettings
from backend.main import create_app


_TEST_API_KEY = "test-api-key"


# build_test_settings intentionally selects the offline repository path so
# the test verifies the demo asset contract without requiring atlas.
def build_test_settings() -> BackendSettings:
    # we select the offline repository path because the test checks the demo
    # asset contract, not atlas connectivity.
    return BackendSettings(
        mongodb_uri="memory://test",
        mongodb_db_name=f"thriftcycle_demo_asset_test_{uuid4().hex[:8]}",
        mongodb_app_name="thriftcycle-tests",
        cors_origins=("http://localhost:5173",),
        backend_api_key=_TEST_API_KEY,
        seed_demo_data=True,
    )


# this test verifies that demo items serve local demo-asset images instead of
# external placeholder urls.  this is a contract test: if the manifest ever
# switches back to placehold.co urls, the demo will break behind corporate
# firewalls that block external image hosts.
def test_demo_items_use_local_demo_asset_urls() -> None:
    app = create_app(build_test_settings())

    with TestClient(app, headers={"X-API-Key": _TEST_API_KEY}) as client:
        response = client.get("/demo-items")
        assert response.status_code == 200

        payload = response.json()
        assert len(payload) == 16
        assert all(item["image_url"].startswith("/demo-assets/") for item in payload)
        assert all("placehold.co" not in item["image_url"] for item in payload)
