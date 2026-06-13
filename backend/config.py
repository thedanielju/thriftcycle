from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


# frozen dataclass prevents accidental mutation after construction and makes
# settings safe to share across coroutines.
@dataclass(frozen=True)
class BackendSettings:
    mongodb_uri: str
    mongodb_db_name: str
    mongodb_app_name: str
    cors_origins: tuple[str, ...]
    # default empty string means the backend will refuse requests until the
    # key is provisioned, which avoids silently accepting unauthenticated
    # traffic during initial setup.
    backend_api_key: str = ""
    seed_demo_data: bool = True
    # capture storage dir defaults to a local .runtime subdirectory so
    # captured images survive restarts without needing an external volume.
    capture_storage_dir: str = ""
    # 8-hour ttl matches a typical retail shift.  sessions auto-expire so
    # orphaned stations do not hold open connections indefinitely.
    capture_session_ttl_minutes: int = 480

    @classmethod
    def from_env(cls) -> "BackendSettings":
        mongodb_uri = os.environ.get("MONGODB_URI", "").strip()
        mongodb_db_name = os.environ.get("MONGODB_DB_NAME", "").strip()
        mongodb_app_name = os.environ.get("MONGODB_APP_NAME", "").strip() or "thriftcycle"
        backend_api_key = os.environ.get("BACKEND_API_KEY", "").strip()
        raw_origins = os.environ.get(
            "BACKEND_CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        )
        # comma-separated origins match the env var convention used by
        # kubernetes and docker-compose.  the tuple is immutable so cors
        # middleware cannot be reconfigured at runtime.
        cors_origins = tuple(
            origin.strip() for origin in raw_origins.split(",") if origin.strip()
        )
        # default "1" means demo data is seeded unless the operator opts out
        # with "0".  this keeps the demo self-contained for first-time
        # reviewers.
        seed_demo_data = os.environ.get("BACKEND_SEED_DEMO_DATA", "1").strip() != "0"
        capture_storage_dir = os.environ.get("CAPTURE_STORAGE_DIR", "").strip()
        if not capture_storage_dir:
            capture_storage_dir = str(
                Path(__file__).resolve().parent / ".runtime" / "captures"
            )
        raw_capture_session_ttl = os.environ.get(
            "CAPTURE_SESSION_TTL_MINUTES",
            "480",
        ).strip()

        # required fields raise at startup rather than at first request so
        # misconfigurations are caught immediately during deployment.
        if not mongodb_uri:
            raise RuntimeError("MONGODB_URI is required for the backend.")
        if not mongodb_db_name:
            raise RuntimeError("MONGODB_DB_NAME is required for the backend.")
        if not backend_api_key:
            raise RuntimeError("BACKEND_API_KEY is required for the backend.")
        try:
            # floor of 30 minutes prevents operators from setting a ttl so low
            # that sessions expire during a single capture workflow.
            capture_session_ttl_minutes = max(int(raw_capture_session_ttl), 30)
        except ValueError as exc:
            raise RuntimeError("CAPTURE_SESSION_TTL_MINUTES must be an integer.") from exc

        return cls(
            mongodb_uri=mongodb_uri,
            mongodb_db_name=mongodb_db_name,
            mongodb_app_name=mongodb_app_name,
            cors_origins=cors_origins,
            backend_api_key=backend_api_key,
            seed_demo_data=seed_demo_data,
            capture_storage_dir=capture_storage_dir,
            capture_session_ttl_minutes=capture_session_ttl_minutes,
        )
