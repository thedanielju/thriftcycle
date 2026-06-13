from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import TYPE_CHECKING, Any
from uuid import uuid4

if TYPE_CHECKING:
    import pandas as pd


MODULE_DIR = Path(__file__).resolve().parent

CANONICAL_COLUMNS = [
    "_id",
    "date_listed",
    "item_name",
    "category",
    "subcategory",
    "brand",
    "condition",
    "price_listed",
    "status",
    "date_sold",
]

REQUIRED_TRAIN_COLUMNS = {"date_listed", "item_name", "category", "price_listed", "status"}
REQUIRED_PREDICT_COLUMNS = {"date_listed", "item_name", "category", "price_listed"}

COLUMN_ALIASES = {
    "_id": ["_id", "id"],
    "date_listed": ["date_listed", "Date", "date", "listed_at"],
    "item_name": ["item_name", "Item", "item", "title"],
    "category": ["category", "Category"],
    "subcategory": ["subcategory", "Subcategory"],
    "brand": ["brand", "Brand"],
    "condition": ["condition", "Condition"],
    "price_listed": ["price_listed", "Price", "price"],
    "status": ["status", "Status"],
    "date_sold": ["date_sold", "Date_When_Sold", "date_when_sold", "sold_at"],
}

OPTIONAL_DEFAULTS = {
    "_id": "",
    "subcategory": "Unknown",
    "brand": "Unknown",
    "condition": "Unknown",
    "date_sold": None,
}

SOLD_STATUS_VALUES = {"sold"}
DONATED_STATUS_VALUES = {"donated", "donation"}
IN_STORAGE_STATUS_VALUES = {"in storage", "storage", "available", "listed", "not sold", "unsold"}

DEFAULT_DEMO_DATA_PATH = "data/demo_listings.csv"
DEFAULT_MODEL_DIR = "artifacts/model_artifacts"
DEFAULT_CAPTURE_DIR = "artifacts/captured_images"
DEFAULT_REPORT_PATH = "artifacts/reports/best_sellers_report.json"
DEFAULT_DEMO_ROWS = 2500
DEFAULT_RANDOM_SEED = 42
DEFAULT_TEST_FRACTION = 0.2


def unwrap_extended_json(value: Any) -> Any:
    # we flatten mongo extended json wrappers so $oid and $date export as plain
    # scalars and the rest of the pipeline never sees the nested shapes.
    if isinstance(value, dict):
        if "$oid" in value:
            return value["$oid"]
        if "$date" in value:
            return value["$date"]
    return value


def _require_pandas():
    import pandas as pd

    return pd


def read_dataset(data_path: str | Path) -> pd.DataFrame:
    pd = _require_pandas()
    path = Path(data_path)
    if not path.exists():
        raise FileNotFoundError(f"Data file not found: {path}")

    suffix = path.suffix.lower()
    if suffix == ".csv":
        df = pd.read_csv(path)
    elif suffix == ".jsonl":
        df = pd.read_json(path, lines=True)
    elif suffix == ".json":
        with path.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
        if isinstance(payload, dict):
            if "records" in payload and isinstance(payload["records"], list):
                payload = payload["records"]
            elif "data" in payload and isinstance(payload["data"], list):
                payload = payload["data"]
            else:
                payload = [payload]
        df = pd.json_normalize(payload)
    else:
        raise ValueError("Supported file types are .csv, .json, and .jsonl")

    return df.apply(lambda column: column.map(unwrap_extended_json))


def rename_to_canonical(df: pd.DataFrame) -> pd.DataFrame:
    rename_map: dict[str, str] = {}
    lower_map = {column.lower(): column for column in df.columns}

    for canonical, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            if alias in df.columns:
                rename_map[alias] = canonical
                break
            lowered = alias.lower()
            if lowered in lower_map:
                rename_map[lower_map[lowered]] = canonical
                break

    return df.rename(columns=rename_map)


def load_listing_history(data_path: str | Path) -> pd.DataFrame:
    pd = _require_pandas()
    df = rename_to_canonical(read_dataset(data_path)).copy()

    for column, default_value in OPTIONAL_DEFAULTS.items():
        if column not in df.columns:
            df[column] = default_value

    missing = [column for column in REQUIRED_TRAIN_COLUMNS if column not in df.columns]
    if missing:
        raise ValueError("Missing required columns: " + ", ".join(sorted(missing)))

    text_columns = ["_id", "item_name", "category", "subcategory", "brand", "condition"]
    for column in text_columns:
        df[column] = (
            df[column]
            .fillna("Unknown")
            .astype(str)
            .str.strip()
            .replace({"": "Unknown"})
        )

    df["date_listed"] = pd.to_datetime(df["date_listed"], errors="coerce", utc=True)
    df["date_sold"] = pd.to_datetime(df["date_sold"], errors="coerce", utc=True)
    df["price_listed"] = pd.to_numeric(df["price_listed"], errors="coerce")
    df["status"] = df["status"].fillna("Unknown").astype(str).str.strip().str.lower()

    df = df.dropna(subset=["date_listed", "price_listed", "item_name", "category", "status"]).copy()
    if df.empty:
        raise ValueError("No valid rows remain after preprocessing.")

    # we precompute the status buckets here so downstream consumers branch on booleans
    # instead of re-parsing the free-text status field each time.
    df["is_sold"] = df["status"].isin(SOLD_STATUS_VALUES)
    df["is_donated"] = df["status"].isin(DONATED_STATUS_VALUES)
    df["is_in_storage"] = df["status"].isin(IN_STORAGE_STATUS_VALUES)
    return df


def sha256_for_file(path: str | Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def make_run_id(prefix: str) -> str:
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    return f"{prefix}-{timestamp}-{uuid4().hex[:8]}"
