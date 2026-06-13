from __future__ import annotations

import asyncio

from pymongo import AsyncMongoClient

from backend.config import BackendSettings
from backend.repository import ThriftCycleRepository


# seed_mongo is a one-shot script that pushes demo data into a running mongodb
# cluster.  it is useful for manual smoke tests or for priming a staging
# environment without starting the full backend.
async def main() -> int:
    settings = BackendSettings.from_env()
    client = AsyncMongoClient(
        settings.mongodb_uri,
        appname=settings.mongodb_app_name,
    )
    try:
        repository = ThriftCycleRepository(client, settings.mongodb_db_name)
        await repository.ensure_indexes()
        await repository.seed_demo_data()
    finally:
        await client.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
