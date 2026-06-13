from __future__ import annotations

import os
from pathlib import Path


# default env vars point to the in-memory repository so the public test suite
# runs without any mongodb credentials or network access.
os.environ.setdefault("MONGODB_URI", "memory://test")
os.environ.setdefault("MONGODB_DB_NAME", "thriftcycle_public_tests")
os.environ.setdefault("BACKEND_API_KEY", "test-api-key")
os.environ.setdefault("MONGODB_APP_NAME", "thriftcycle-tests")


def pytest_configure() -> None:
    # if a local .env exists, load it for manual integration tests against a
    # real atlas cluster.  override=False means the defaults above are not
    # clobbered, keeping the normal public pytest path offline.
    env_path = Path(__file__).resolve().parents[2] / ".env"
    if not env_path.is_file():
        return

    try:
        from dotenv import load_dotenv  # type: ignore
    except Exception:
        return

    load_dotenv(dotenv_path=env_path, override=False)
