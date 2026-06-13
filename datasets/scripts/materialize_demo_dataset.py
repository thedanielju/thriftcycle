from __future__ import annotations

import argparse
import json
import re
import time
from io import BytesIO
from pathlib import Path
from typing import Any

import requests
from PIL import Image, ImageOps


REPO_ROOT = Path(__file__).resolve().parents[2]
MANIFEST_PATH = REPO_ROOT / "datasets" / "manifest" / "open_license_demo_dataset.json"
# materialized demo assets are jpegs served as static files by the backend.
# they are not checked into git because they are downloaded from wikimedia
# commons and re-rendered to a fixed size.
OUTPUT_DIR = REPO_ROOT / "datasets" / "materialized" / "demo-assets"
# provenance json records the license, artist, and download url for each asset
# so the project can demonstrate compliance with wikimedia commons attribution
# requirements.
PROVENANCE_PATH = REPO_ROOT / "datasets" / "materialized" / "demo-provenance.json"
COMMONS_API_URL = "https://commons.wikimedia.org/w/api.php"
# a custom user agent is required by the wikimedia commons api policy.
USER_AGENT = "ThriftCycleDatasetBot/1.0 (contact danielju)"
# background color for the square canvas that images are pasted onto.
BACKGROUND_RGB = (245, 244, 239)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true", help="Re-download and overwrite existing files.")
    parser.add_argument("--size", type=int, default=640, help="Square output size in pixels.")
    parser.add_argument(
        "--sleep-seconds",
        type=float,
        default=0.8,
        help="Delay between image downloads to avoid hammering Commons.",
    )
    return parser.parse_args()


def load_manifest() -> dict[str, Any]:
    with MANIFEST_PATH.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def build_session() -> requests.Session:
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT})
    return session


# fetch_commons_metadata calls the wikimedia commons imageinfo api to get the
# download url and license metadata for a single file.  html tags are stripped
# from the extmetadata fields because the api returns them as html fragments.
def fetch_commons_metadata(
    session: requests.Session,
    file_title: str,
    *,
    thumb_width: int,
) -> dict[str, Any]:
    response = session.get(
        COMMONS_API_URL,
        params={
            "action": "query",
            "format": "json",
            "titles": file_title,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata",
            "iiurlwidth": thumb_width,
        },
        timeout=30,
    )
    response.raise_for_status()
    data = response.json()
    page = next(iter(data["query"]["pages"].values()))
    info = page["imageinfo"][0]
    metadata = info.get("extmetadata", {})

    def field(name: str) -> str:
        value = metadata.get(name, {}).get("value", "")
        if not value:
            return ""
        value = re.sub(r"<br\s*/?>", " ", value)
        value = re.sub(r"<[^>]+>", " ", value)
        return " ".join(value.split())

    return {
        "description_url": info.get("descriptionurl", ""),
        "original_url": info.get("url", ""),
        "download_url": info.get("thumburl") or info.get("url", ""),
        "artist": field("Artist"),
        "credit": field("Credit"),
        "license_short_name": field("LicenseShortName"),
        "license_url": field("LicenseUrl"),
        "usage_terms": field("UsageTerms"),
        "attribution_required": field("AttributionRequired"),
    }


# download_with_retry handles http 429 responses by sleeping with linear
# backoff.  wikimedia commons rate-limits aggressive clients, so a simple
# retry loop is more reliable than failing on the first 429.
def download_with_retry(session: requests.Session, url: str) -> bytes:
    for attempt in range(5):
        response = session.get(url, timeout=60)
        if response.status_code == 429:
            time.sleep(1.5 * (attempt + 1))
            continue
        response.raise_for_status()
        return response.content
    raise RuntimeError(f"Repeated 429 responses while downloading {url}")


# render_square_image normalizes any input image to a fixed-size square jpeg
# with consistent padding.  exif orientation is applied first so portrait
# photos are not flipped.  the warm off-white background avoids harsh
# borders when the image aspect ratio does not match the square.
def render_square_image(image_bytes: bytes, size: int) -> Image.Image:
    source = Image.open(BytesIO(image_bytes))
    source = ImageOps.exif_transpose(source)
    if source.mode not in ("RGB", "L"):
        background = Image.new("RGBA", source.size, (255, 255, 255, 255))
        background.alpha_composite(source.convert("RGBA"))
        source = background.convert("RGB")
    else:
        source = source.convert("RGB")

    contained = ImageOps.contain(source, (size, size))
    canvas = Image.new("RGB", (size, size), BACKGROUND_RGB)
    offset = ((size - contained.width) // 2, (size - contained.height) // 2)
    canvas.paste(contained, offset)
    return canvas


def main() -> int:
    args = parse_args()
    manifest = load_manifest()
    items = manifest["items"]

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    PROVENANCE_PATH.parent.mkdir(parents=True, exist_ok=True)

    session = build_session()
    provenance_rows: list[dict[str, Any]] = []

    for item in items:
        source = item["source"]
        demo_item = item["demo_item"]
        image_id = demo_item["image_id"]
        output_path = OUTPUT_DIR / f"{image_id}.jpg"

        live_metadata = fetch_commons_metadata(
            session,
            source["file_title"],
            thumb_width=max(args.size * 2, 1200),
        )
        provenance_rows.append(
            {
                "image_id": image_id,
                "file_title": source["file_title"],
                "expected_license_short_name": source["license_short_name"],
                "expected_license_url": source["license_url"],
                **live_metadata,
            }
        )

        if output_path.exists() and not args.force:
            continue

        image_bytes = download_with_retry(session, live_metadata["download_url"])
        normalized = render_square_image(image_bytes, args.size)
        normalized.save(output_path, format="JPEG", quality=88, optimize=True)
        time.sleep(args.sleep_seconds)

    with PROVENANCE_PATH.open("w", encoding="utf-8") as handle:
        json.dump(provenance_rows, handle, indent=2, ensure_ascii=False)
        handle.write("\n")

    print(f"Wrote {len(items)} assets to {OUTPUT_DIR}")
    print(f"Wrote provenance report to {PROVENANCE_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
