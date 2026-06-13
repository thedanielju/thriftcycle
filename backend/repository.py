from __future__ import annotations

import types
from types import SimpleNamespace
from typing import get_args, get_origin

from pydantic import BaseModel
from pymongo import ASCENDING, ReturnDocument
from pymongo.errors import DuplicateKeyError

from backend.demo_data import DEFAULT_GAYLORDS, DEMO_BUNDLES
from backend.schemas import (
    CaptureImageStoredRecord,
    CaptureSessionStoredRecord,
    DemoItem,
    GaylordRecord,
    IntakePredictionRecord,
    ModelRunRecord,
    PriceChannelPredictionRecord,
    ProcessedItemRecord,
    RulesResultRecord,
)


# _sanitize_value walks pydantic model annotations to coerce raw mongo
# documents into the types pydantic expects.  mongo returns plain dicts for
# nested sub-documents, but pydantic needs those dicts passed through the model
# constructor so validators run and missing defaults are populated.
def _sanitize_value(annotation, value):
    if value is None:
        return None

    origin = get_origin(annotation)
    if origin in (list, tuple):
        item_annotation = get_args(annotation)[0] if get_args(annotation) else object
        return [_sanitize_value(item_annotation, item) for item in value]

    if origin in (dict,):
        return value

    if origin in (types.UnionType, getattr(types, "UnionType", object)) or origin is None:
        union_args = [arg for arg in get_args(annotation) if arg is not type(None)]
        if union_args:
            for arg in union_args:
                if isinstance(arg, type) and issubclass(arg, BaseModel) and isinstance(value, dict):
                    return _document_for_model(arg, value)
            return _sanitize_value(union_args[0], value)

    if isinstance(annotation, type) and issubclass(annotation, BaseModel) and isinstance(value, dict):
        return _document_for_model(annotation, value)

    return value


# _document_for_model filters a raw mongo document to only the fields the
# pydantic model knows about.  this prevents extra mongo fields like _id or
# internal storage metadata from leaking into pydantic constructors.
# _document_for_model filters a raw mongo document to only the fields the
# pydantic model knows about.  this prevents extra mongo fields like _id or
# internal storage metadata from leaking into pydantic constructors.
def _document_for_model(model_type, document: dict | None):
    if not document:
        return None
    sanitized = {}
    for key, field in model_type.model_fields.items():
        if key not in document:
            continue
        sanitized[key] = _sanitize_value(field.annotation, document[key])
    return sanitized


# thriftcyclerepository is the production data layer backed by async mongodb.
# each collection maps to one pydantic record type so the service layer never
# writes raw dicts directly.
class ThriftCycleRepository:
    def __init__(self, client, db_name: str) -> None:
        self.client = client
        self.db = client[db_name]
        self.demo_items = self.db["demo_items"]
        self.intake_predictions = self.db["intake_predictions"]
        self.price_channel_predictions = self.db["price_channel_predictions"]
        self.rules_results = self.db["rules_results"]
        self.processed_items = self.db["processed_items"]
        self.gaylords = self.db["gaylords"]
        self.model_runs = self.db["model_runs"]
        self.capture_sessions = self.db["capture_sessions"]
        self.capture_images = self.db["capture_images"]

    async def ping(self) -> bool:
        response = await self.client.admin.command("ping")
        return response.get("ok") == 1.0

    # ensure_indexes creates unique and compound indexes on startup.  the
    # unique indexes prevent duplicate predictions or items even if the api
    # layer races.  compound indexes support the dashboard's sorted queries.
    async def ensure_indexes(self) -> None:
        await self.demo_items.create_index([("image_id", ASCENDING)], unique=True)
        await self.intake_predictions.create_index([("prediction_id", ASCENDING)], unique=True)
        await self.intake_predictions.create_index([("item_id", ASCENDING)])
        await self.intake_predictions.create_index([("image_id", ASCENDING)])
        await self.price_channel_predictions.create_index(
            [("prediction_id", ASCENDING)], unique=True
        )
        await self.price_channel_predictions.create_index([("item_id", ASCENDING)])
        await self.rules_results.create_index([("rules_result_id", ASCENDING)], unique=True)
        await self.rules_results.create_index([("item_id", ASCENDING)])
        await self.processed_items.create_index([("item_id", ASCENDING)], unique=True)
        await self.processed_items.create_index([("timestamp", ASCENDING)])
        await self.gaylords.create_index([("gaylord_id", ASCENDING)], unique=True)
        await self.gaylords.create_index([("status", ASCENDING), ("category_code", ASCENDING)])
        await self.model_runs.create_index([("run_id", ASCENDING)], unique=True)
        await self.model_runs.create_index([("model_name", ASCENDING), ("started_at", ASCENDING)])
        await self.capture_sessions.create_index([("session_id", ASCENDING)], unique=True)
        await self.capture_sessions.create_index([("status", ASCENDING), ("last_seen_at", ASCENDING)])
        await self.capture_images.create_index([("image_id", ASCENDING)], unique=True)
        await self.capture_images.create_index([("session_id", ASCENDING), ("created_at", ASCENDING)])

    # seed_demo_data uses $setOnInsert so re-seeding is idempotent: existing
    # items are not overwritten if the app restarts.
    async def seed_demo_data(self) -> None:
        for bundle in DEMO_BUNDLES:
            demo_item = bundle.demo_item.model_dump()
            await self.demo_items.update_one(
                {"image_id": bundle.demo_item.image_id},
                {"$setOnInsert": demo_item},
                upsert=True,
            )

        for gaylord in DEFAULT_GAYLORDS:
            await self.gaylords.update_one(
                {"gaylord_id": gaylord.gaylord_id},
                {"$setOnInsert": gaylord.model_dump()},
                upsert=True,
            )

    async def list_demo_items(self) -> list[DemoItem]:
        cursor = self.demo_items.find({}, {"_id": 0}).sort("image_id", ASCENDING)
        return [
            DemoItem(**_document_for_model(DemoItem, document))
            async for document in cursor
        ]

    async def get_demo_item(self, image_id: str) -> DemoItem | None:
        document = await self.demo_items.find_one({"image_id": image_id}, {"_id": 0})
        return (
            DemoItem(**_document_for_model(DemoItem, document))
            if document
            else None
        )

    async def list_gaylords(self) -> list[GaylordRecord]:
        cursor = self.gaylords.find({}, {"_id": 0}).sort(
            [("category_code", ASCENDING), ("gaylord_id", ASCENDING)]
        )
        return [
            GaylordRecord(**_document_for_model(GaylordRecord, document))
            async for document in cursor
        ]

    async def create_gaylord(self, gaylord: GaylordRecord) -> GaylordRecord:
        await self.gaylords.insert_one(gaylord.model_dump(exclude_none=True))
        return gaylord

    async def update_gaylord_fullness(
        self,
        *,
        gaylord_id: str,
        fullness_percent: int,
        status: str,
        updated_at: str,
    ) -> GaylordRecord | None:
        document = await self.gaylords.find_one_and_update(
            {"gaylord_id": gaylord_id},
            {
                "$set": {
                    "fullness_percent": fullness_percent,
                    "status": status,
                    "updated_at": updated_at,
                }
            },
            projection={"_id": 0},
            return_document=ReturnDocument.AFTER,
        )
        return (
            GaylordRecord(**_document_for_model(GaylordRecord, document))
            if document
            else None
        )

    async def create_intake_prediction(
        self, record: IntakePredictionRecord
    ) -> IntakePredictionRecord:
        await self.intake_predictions.insert_one(record.model_dump(exclude_none=True))
        return record

    async def intake_prediction_exists(self, prediction_id: str) -> bool:
        document = await self.intake_predictions.find_one(
            {"prediction_id": prediction_id},
            {"_id": 1},
        )
        return document is not None

    async def get_latest_intake_prediction(
        self,
        item_id: str,
    ) -> IntakePredictionRecord | None:
        document = await self.intake_predictions.find_one(
            {"item_id": item_id},
            {"_id": 0},
            sort=[("created_at", -1)],
        )
        return (
            IntakePredictionRecord(
                **_document_for_model(IntakePredictionRecord, document)
            )
            if document
            else None
        )

    async def create_price_channel_prediction(
        self, record: PriceChannelPredictionRecord
    ) -> PriceChannelPredictionRecord:
        await self.price_channel_predictions.insert_one(record.model_dump(exclude_none=True))
        return record

    async def price_channel_prediction_exists(self, prediction_id: str) -> bool:
        document = await self.price_channel_predictions.find_one(
            {"prediction_id": prediction_id},
            {"_id": 1},
        )
        return document is not None

    async def create_rules_result(self, record: RulesResultRecord) -> RulesResultRecord:
        await self.rules_results.insert_one(record.model_dump(exclude_none=True))
        return record

    async def create_processed_item(
        self, record: ProcessedItemRecord
    ) -> ProcessedItemRecord:
        await self.processed_items.insert_one(record.model_dump(exclude_none=True))
        return record

    async def get_processed_item(self, item_id: str) -> ProcessedItemRecord | None:
        document = await self.processed_items.find_one({"item_id": item_id}, {"_id": 0})
        return (
            ProcessedItemRecord(**_document_for_model(ProcessedItemRecord, document))
            if document
            else None
        )

    async def update_processed_item_ecommerce_handoff(
        self,
        *,
        item_id: str,
        status: str,
        review_note: str | None,
        reviewed_at: str,
        updated_at: str,
    ) -> ProcessedItemRecord | None:
        document = await self.processed_items.find_one_and_update(
            {"item_id": item_id},
            {
                "$set": {
                    "ecommerce_handoff.status": status,
                    "ecommerce_handoff.review_note": review_note,
                    "ecommerce_handoff.reviewed_at": reviewed_at,
                    "ecommerce_handoff.updated_at": updated_at,
                    "updated_at": updated_at,
                }
            },
            projection={"_id": 0},
            return_document=ReturnDocument.AFTER,
        )
        return (
            ProcessedItemRecord(**_document_for_model(ProcessedItemRecord, document))
            if document
            else None
        )

    async def list_processed_items(self, *, date_prefix: str | None = None) -> list[ProcessedItemRecord]:
        query: dict[str, object] = {}
        if date_prefix:
            query["timestamp"] = {"$regex": f"^{date_prefix}"}

        cursor = self.processed_items.find(query, {"_id": 0}).sort("timestamp", -1)
        return [
            ProcessedItemRecord(**_document_for_model(ProcessedItemRecord, document))
            async for document in cursor
        ]

    async def create_model_run(self, record: ModelRunRecord) -> ModelRunRecord:
        await self.model_runs.insert_one(record.model_dump(exclude_none=True))
        return record

    async def delete_rules_result(self, rules_result_id: str) -> None:
        await self.rules_results.delete_one({"rules_result_id": rules_result_id})

    async def create_capture_session(
        self,
        record: CaptureSessionStoredRecord,
    ) -> CaptureSessionStoredRecord:
        await self.capture_sessions.insert_one(
            record.model_dump(exclude={"connect_url"}, exclude_none=True)
        )
        return record

    async def get_capture_session(
        self,
        session_id: str,
    ) -> CaptureSessionStoredRecord | None:
        document = await self.capture_sessions.find_one({"session_id": session_id}, {"_id": 0})
        return (
            CaptureSessionStoredRecord(
                **_document_for_model(CaptureSessionStoredRecord, document)
            )
            if document
            else None
        )

    async def replace_capture_session(
        self,
        record: CaptureSessionStoredRecord,
    ) -> CaptureSessionStoredRecord:
        await self.capture_sessions.replace_one(
            {"session_id": record.session_id},
            record.model_dump(exclude={"connect_url"}, exclude_none=True),
            upsert=True,
        )
        return record

    async def create_capture_image(
        self,
        record: CaptureImageStoredRecord,
    ) -> CaptureImageStoredRecord:
        await self.capture_images.insert_one(record.model_dump(exclude_none=True))
        return record

    async def get_capture_image(
        self,
        image_id: str,
    ) -> CaptureImageStoredRecord | None:
        document = await self.capture_images.find_one({"image_id": image_id}, {"_id": 0})
        return (
            CaptureImageStoredRecord(
                **_document_for_model(CaptureImageStoredRecord, document)
            )
            if document
            else None
        )

    async def delete_capture_image(self, image_id: str) -> None:
        await self.capture_images.delete_one({"image_id": image_id})


# inmemorythriftcyclerepository mirrors the mongo repository contract using
# plain dicts.  portfolio reviewers can run the full api test suite without a
# mongodb atlas account.  each collection gets its own dict so accidental
# cross-collection coupling is easy to spot.
class InMemoryThriftCycleRepository:
    """Small async repository used by public tests when MongoDB is unavailable.

    The production app uses ``ThriftCycleRepository`` above with a real
    ``AsyncMongoClient``.  Portfolio reviewers should still be able to run the
    API tests without a cloud database, so this class mirrors the repository
    contract with dictionaries and Pydantic model copies.  The implementation is
    intentionally explicit: each collection gets its own dictionary so test
    behavior stays close to the Mongo-backed path and accidental cross-collection
    coupling is easy to see.
    """

    def __init__(self, db_name: str = "thriftcycle_memory") -> None:
        self.db = SimpleNamespace(name=db_name)
        self.demo_items: dict[str, DemoItem] = {}
        self.intake_predictions: dict[str, IntakePredictionRecord] = {}
        self.price_channel_predictions: dict[str, PriceChannelPredictionRecord] = {}
        self.rules_results: dict[str, RulesResultRecord] = {}
        self.processed_items: dict[str, ProcessedItemRecord] = {}
        self.gaylords: dict[str, GaylordRecord] = {}
        self.model_runs: dict[str, ModelRunRecord] = {}
        self.capture_sessions: dict[str, CaptureSessionStoredRecord] = {}
        self.capture_images: dict[str, CaptureImageStoredRecord] = {}

    async def ping(self) -> bool:
        return True

    async def ensure_indexes(self) -> None:
        # mongodb owns index enforcement in production.  in memory, we enforce
        # uniqueness at the insert points where tests need duplicate-key behavior.
        return None

    async def seed_demo_data(self) -> None:
        for bundle in DEMO_BUNDLES:
            self.demo_items.setdefault(
                bundle.demo_item.image_id,
                bundle.demo_item.model_copy(deep=True),
            )

        for gaylord in DEFAULT_GAYLORDS:
            self.gaylords.setdefault(
                gaylord.gaylord_id,
                gaylord.model_copy(deep=True),
            )

    async def list_demo_items(self) -> list[DemoItem]:
        return [
            item.model_copy(deep=True)
            for _, item in sorted(self.demo_items.items(), key=lambda pair: pair[0])
        ]

    async def get_demo_item(self, image_id: str) -> DemoItem | None:
        item = self.demo_items.get(image_id)
        return item.model_copy(deep=True) if item else None

    async def list_gaylords(self) -> list[GaylordRecord]:
        return [
            gaylord.model_copy(deep=True)
            for _, gaylord in sorted(
                self.gaylords.items(),
                key=lambda pair: (pair[1].category_code, pair[0]),
            )
        ]

    async def create_gaylord(self, gaylord: GaylordRecord) -> GaylordRecord:
        if gaylord.gaylord_id in self.gaylords:
            raise DuplicateKeyError("gaylord_id already exists")
        self.gaylords[gaylord.gaylord_id] = gaylord.model_copy(deep=True)
        return gaylord

    async def update_gaylord_fullness(
        self,
        *,
        gaylord_id: str,
        fullness_percent: int,
        status: str,
        updated_at: str,
    ) -> GaylordRecord | None:
        existing = self.gaylords.get(gaylord_id)
        if not existing:
            return None
        updated = existing.model_copy(
            update={
                "fullness_percent": fullness_percent,
                "status": status,
                "updated_at": updated_at,
            },
            deep=True,
        )
        self.gaylords[gaylord_id] = updated
        return updated.model_copy(deep=True)

    async def create_intake_prediction(
        self, record: IntakePredictionRecord
    ) -> IntakePredictionRecord:
        self.intake_predictions[record.prediction_id] = record.model_copy(deep=True)
        return record

    async def intake_prediction_exists(self, prediction_id: str) -> bool:
        return prediction_id in self.intake_predictions

    async def get_latest_intake_prediction(
        self,
        item_id: str,
    ) -> IntakePredictionRecord | None:
        matches = [
            record
            for record in self.intake_predictions.values()
            if record.item_id == item_id
        ]
        if not matches:
            return None
        latest = max(matches, key=lambda record: record.created_at)
        return latest.model_copy(deep=True)

    async def create_price_channel_prediction(
        self, record: PriceChannelPredictionRecord
    ) -> PriceChannelPredictionRecord:
        self.price_channel_predictions[record.prediction_id] = record.model_copy(deep=True)
        return record

    async def price_channel_prediction_exists(self, prediction_id: str) -> bool:
        return prediction_id in self.price_channel_predictions

    async def create_rules_result(self, record: RulesResultRecord) -> RulesResultRecord:
        self.rules_results[record.rules_result_id] = record.model_copy(deep=True)
        return record

    async def create_processed_item(
        self, record: ProcessedItemRecord
    ) -> ProcessedItemRecord:
        if record.item_id in self.processed_items:
            raise DuplicateKeyError("item_id already exists")
        self.processed_items[record.item_id] = record.model_copy(deep=True)
        return record

    async def get_processed_item(self, item_id: str) -> ProcessedItemRecord | None:
        record = self.processed_items.get(item_id)
        return record.model_copy(deep=True) if record else None

    async def update_processed_item_ecommerce_handoff(
        self,
        *,
        item_id: str,
        status: str,
        review_note: str | None,
        reviewed_at: str,
        updated_at: str,
    ) -> ProcessedItemRecord | None:
        record = self.processed_items.get(item_id)
        if not record or not record.ecommerce_handoff:
            return None
        handoff = record.ecommerce_handoff.model_copy(
            update={
                "status": status,
                "review_note": review_note,
                "reviewed_at": reviewed_at,
                "updated_at": updated_at,
            },
            deep=True,
        )
        updated = record.model_copy(
            update={"ecommerce_handoff": handoff, "updated_at": updated_at},
            deep=True,
        )
        self.processed_items[item_id] = updated
        return updated.model_copy(deep=True)

    async def list_processed_items(
        self, *, date_prefix: str | None = None
    ) -> list[ProcessedItemRecord]:
        records = list(self.processed_items.values())
        if date_prefix:
            records = [
                record for record in records if record.timestamp.startswith(date_prefix)
            ]
        return [
            record.model_copy(deep=True)
            for record in sorted(records, key=lambda item: item.timestamp, reverse=True)
        ]

    async def create_model_run(self, record: ModelRunRecord) -> ModelRunRecord:
        self.model_runs[record.run_id] = record.model_copy(deep=True)
        return record

    async def delete_rules_result(self, rules_result_id: str) -> None:
        self.rules_results.pop(rules_result_id, None)

    async def create_capture_session(
        self,
        record: CaptureSessionStoredRecord,
    ) -> CaptureSessionStoredRecord:
        self.capture_sessions[record.session_id] = record.model_copy(deep=True)
        return record

    async def get_capture_session(
        self,
        session_id: str,
    ) -> CaptureSessionStoredRecord | None:
        record = self.capture_sessions.get(session_id)
        return record.model_copy(deep=True) if record else None

    async def replace_capture_session(
        self,
        record: CaptureSessionStoredRecord,
    ) -> CaptureSessionStoredRecord:
        self.capture_sessions[record.session_id] = record.model_copy(deep=True)
        return record

    async def create_capture_image(
        self,
        record: CaptureImageStoredRecord,
    ) -> CaptureImageStoredRecord:
        self.capture_images[record.image_id] = record.model_copy(deep=True)
        return record

    async def get_capture_image(
        self,
        image_id: str,
    ) -> CaptureImageStoredRecord | None:
        record = self.capture_images.get(image_id)
        return record.model_copy(deep=True) if record else None

    async def delete_capture_image(self, image_id: str) -> None:
        self.capture_images.pop(image_id, None)
