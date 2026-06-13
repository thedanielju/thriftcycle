from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Dict, List, Optional, Set, Tuple

# local category codes are heuristic buckets for downstream sorting.
# they are not google vision-native classes.

CLOTH = [
    "shirt",
    "t-shirt",
    "blouse",
    "jacket",
    "coat",
    "hoodie",
    "pants",
    "jeans",
    "shorts",
    "dress",
    "skirt",
    "sweater",
]

SHOES = ["shoe", "sneaker", "boot", "sandal", "heel"]
BOOKS = ["book", "textbook", "novel", "magazine"]
LINENS = ["towel", "sheet", "blanket", "pillowcase", "linen", "linens"]
ELECTRICAL = ["laptop", "phone", "tablet", "tv", "appliance", "charger"]

CATEGORY_KEYWORDS: Dict[str, List[str]] = {
    "C": CLOTH,
    "S": SHOES,
    "B": BOOKS,
    "L": LINENS,
    "E": ELECTRICAL,
}

# exact mapping (used first when top_label is a canonical keyword)
CATEGORY_MAP: Dict[str, str] = {k: "C" for k in CLOTH}
CATEGORY_MAP.update({k: "S" for k in SHOES})
CATEGORY_MAP.update({k: "B" for k in BOOKS})
CATEGORY_MAP.update({k: "L" for k in LINENS})
CATEGORY_MAP.update({k: "E" for k in ELECTRICAL})


@dataclass(frozen=True)
class CategoryDefinition:
    code: str
    name: str
    description: str
    keywords: Tuple[str, ...]


CATEGORY_NAMES: Dict[str, str] = {
    "C": "cloth",
    "S": "shoes",
    "B": "books",
    "L": "linens",
    "E": "electrical",
    "M": "miscellaneous",
}

CATEGORY_DESCRIPTIONS: Dict[str, str] = {
    "C": "Apparel and clothing-related items matched from the local keyword list.",
    "S": "Footwear items matched from the local keyword list.",
    "B": "Books and print media matched from the local keyword list.",
    "L": "Linens and bedding items matched from the local keyword list.",
    "E": "Electrical or electronic items matched from the local keyword list.",
    "M": "Fallback when no configured keyword match is present.",
}

CATEGORY_DEFINITIONS: Dict[str, CategoryDefinition] = {
    code: CategoryDefinition(
        code=code,
        name=name,
        description=CATEGORY_DESCRIPTIONS[code],
        keywords=tuple(CATEGORY_KEYWORDS.get(code, [])),
    )
    for code, name in CATEGORY_NAMES.items()
}


_WS_RE = re.compile(r"\s+")
_NONWORD_RE = re.compile(r"[^a-z0-9]+")


def norm(s: str) -> str:
    s = (s or "").strip().lower()
    s = s.replace("_", " ").replace("-", " ")
    s = _NONWORD_RE.sub(" ", s)
    s = _WS_RE.sub(" ", s).strip()
    return s


def variants(keyword: str) -> List[str]:
    k = norm(keyword)
    out = {k}
    if " " in k:
        out.add(k.replace(" ", ""))  # e.g. "t shirt" -> "tshirt"
    if k.endswith("s"):
        out.add(k[:-1])
    else:
        out.add(k + "s")
    return sorted(out)


# “Implied” labels to make category matching less strict.
LABEL_EXPANSIONS: list[tuple[str, list[str]]] = [
    # cloth-ish signals → map to canonical CLOTH keywords
    ("denim", ["jeans"]),
    ("jean", ["jeans"]),
    ("sleeve", ["shirt"]),
    ("sleeveless", ["shirt"]),
    ("textile", ["shirt"]),
    ("crop top", ["shirt"]),
    ("top", ["shirt"]),
    ("cardigan", ["sweater"]),
    ("hood", ["hoodie"]),
    ("vest", ["jacket"]),
    ("coat", ["coat"]),
    ("dress", ["dress"]),
    ("skirt", ["skirt"]),
    # shoes-ish signals
    ("high-heeled", ["heel", "shoe"]),
    ("heel", ["heel", "shoe"]),
    ("boot", ["boot", "shoe"]),
    ("sandal", ["sandal", "shoe"]),
    ("sneaker", ["sneaker", "shoe"]),
    # books / linens / electrical (common variants)
    ("magazine", ["magazine", "book"]),
    ("textbook", ["textbook", "book"]),
    ("novel", ["novel", "book"]),
    ("phone", ["phone"]),
    ("cell phone", ["phone"]),
    ("mobile phone", ["phone"]),
    ("towel", ["towel"]),
    ("blanket", ["blanket"]),
    ("pillow", ["pillowcase"]),
    ("bedsheet", ["sheet"]),
    ("bed sheet", ["sheet"]),
]


def expand_labels(labels: List[str]) -> List[str]:
    """
    Adds a small set of hardcoded "implied" labels to make category matching
    less strict (e.g., 'denim' -> 'jeans', 'crop top' -> 'shirt').
    """
    base = [(l or "").strip().lower() for l in (labels or []) if (l or "").strip()]
    out: list[str] = []
    seen: set[str] = set()

    def _add(x: str) -> None:
        x = (x or "").strip().lower()
        if not x or x in seen:
            return
        seen.add(x)
        out.append(x)

    for l in base:
        _add(l)

    normalized = [norm(l) for l in out]
    for n in normalized:
        for trigger, adds in LABEL_EXPANSIONS:
            t = norm(trigger)
            if not t:
                continue
            if n == t or f" {t} " in f" {n} ":
                for a in adds:
                    _add(a)

    return out


def top_label_to_category(top_label: str) -> Optional[str]:
    return CATEGORY_MAP.get((top_label or "").strip().lower())


def get_category_definition(code: str) -> CategoryDefinition:
    normalized = (code or "").strip().upper()
    return CATEGORY_DEFINITIONS.get(normalized, CATEGORY_DEFINITIONS["M"])


def supported_category_codes() -> Tuple[str, ...]:
    return tuple(CATEGORY_DEFINITIONS.keys())


def _build_relevant_variants() -> Set[str]:
    tokens: list[str] = []
    for kws in CATEGORY_KEYWORDS.values():
        tokens.extend(kws)
    for trigger, adds in LABEL_EXPANSIONS:
        tokens.append(trigger)
        tokens.extend(adds)
    # a few generic terms that help keep "clothing-y" labels.
    tokens.extend(["clothing", "apparel", "garment", "outerwear", "footwear"])

    out: set[str] = set()
    for t in tokens:
        for v in variants(t):
            if v:
                out.add(v)
    return out


_RELEVANT_VARIANTS = _build_relevant_variants()


def is_relevant_label(label: str) -> bool:
    n = norm(label)
    if not n:
        return False
    for kv in _RELEVANT_VARIANTS:
        if n == kv:
            return True
        if f" {kv} " in f" {n} ":
            return True
    return False


def cleanse_labels(labels: List[str]) -> List[str]:
    """
    Remove labels that aren't related to our target categories.
    Keeps only labels that match our category keywords/expansion vocabulary.
    """
    out: list[str] = []
    seen: set[str] = set()
    for l in labels or []:
        s = (l or "").strip().lower()
        if not s:
            continue
        if not is_relevant_label(s):
            continue
        if s in seen:
            continue
        seen.add(s)
        out.append(s)
    return out


def pick_top_label(raw_top_label: str, labels: List[str]) -> str:
    """
    Prefer a canonical category keyword when available; otherwise first cleaned label.
    """
    for l in labels or []:
        if l in CATEGORY_MAP:
            return l
    if labels:
        return labels[0]
    return (raw_top_label or "").strip().lower()


def classify_category(top_label: str, labels: List[str]) -> str:
    """
    Returns one of: C, S, B, L, E, M
    Priority:
      - prefer CLOTH (C) if any clothing signal exists
      - otherwise exact match on top_label via CATEGORY_MAP
      - otherwise scan all labels (including top_label) for keyword matches
      - fallback to M
    """
    top = (top_label or "").strip().lower()

    candidates = [top] + [(l or "").strip().lower() for l in (labels or [])]
    normalized = [norm(c) for c in candidates if c]

    # 1) Linen override: if there's any LINENS signal, return L (even if cloth-y signals exist).
    linen_vars: List[str] = []
    for kw in LINENS:
        linen_vars.extend(variants(kw))
    for c in normalized:
        for kv in linen_vars:
            if not kv:
                continue
            if c == kv or f" {kv} " in f" {c} ":
                return "L"

    # 2) Hard preference: if there's any CLOTH keyword match, return C.
    cloth_vars: List[str] = []
    for kw in CLOTH:
        cloth_vars.extend(variants(kw))
    for c in normalized:
        for kv in cloth_vars:
            if not kv:
                continue
            if c == kv or f" {kv} " in f" {c} ":
                return "C"

    # 3) Next: honor exact top_label mapping (shoe/book/etc) if no CLOTH evidence.
    if top in CATEGORY_MAP:
        return CATEGORY_MAP[top]

    # 4) Finally: scan all categories (S, B, L, E) then fallback.
    for code, keywords in CATEGORY_KEYWORDS.items():
        if code == "C":
            continue
        keyword_vars: List[str] = []
        for kw in keywords:
            keyword_vars.extend(variants(kw))

        for c in normalized:
            for kv in keyword_vars:
                if not kv:
                    continue
                if c == kv:
                    return code
                if f" {kv} " in f" {c} ":
                    return code

    return "M"
