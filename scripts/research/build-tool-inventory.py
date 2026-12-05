"""Rebuild docs/plan/tool-inventory.csv.

Inputs are the competitor mirrors produced by scripts/mirror-research-sites.sh
(default /tmp/opencode/site-research) and the current Liteutils catalog. The
mirrors are third-party content and stay out of the repository; this script
keeps only slugs, generic tool names, categories and structural facts (which
shared implementation an entry is a preset of). No competitor copy is written.

Every `proposed_kind` and `proposed_impl` is a heuristic starting point for the
agent implementing that tool, not a decision. See docs/plan/REARCHITECTURE.md.

Usage:
  python3 -I scripts/research/build-tool-inventory.py [mirror-dir]
"""

import csv
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MIRROR = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/opencode/site-research")
JK_REGISTRY = MIRROR / "jellykit-registry.pretty.js"
BB_TOOLS = MIRROR / "backbencher-tools.json"
MATCHES = MIRROR / "matches.txt"
LU_CATALOG = ROOT / "packages/tools-catalog/src/catalog.json"
OUT = ROOT / "docs/plan/tool-inventory.csv"

CATEGORY_IDS = {
    "images", "pdf", "data", "developer", "text", "design", "career", "files",
    "utilities", "business", "social", "security", "media",
}
OLD_TO_NEW_CATEGORY = {
    "paperwork": "pdf", "snapshots": "images", "motion": "media", "code": "developer",
    "words": "text", "studio": "design", "ledger": "business", "desk": "files",
    "signal": "security", "everyday": "utilities", "kitchen": "kitchen", "body": "health",
}
UNIT_WORDS = (
    "length", "weight", "temperature", "speed", "area", "volume", "time-unit",
    "data-storage", "pressure", "energy", "power", "angle", "frequency", "fuel",
    "force", "torque", "density", "cooking", "shoe-size", "clothing-size",
)
SOCIAL_SIZE = re.compile(
    r"^(instagram|x|twitter|linkedin|youtube|facebook|pinterest|tiktok|threads|og|"
    r"whatsapp|discord|twitch|reddit)-.*(image|banner|header|thumbnail|cover|post|story|avatar)"
)
WORKSPACE = re.compile(
    r"(editor|studio|organizer|reorder|crop|sign|annotat|redact|whiteboard|drawing|draw|"
    r"paint|recorder|collage|meme|kanban|form-fill|fill-form|timeline|trimmer|video-trim|cutter)"
)
KIND_OVERRIDES = {
    "text-redactor": "compute", "json-studio": "compute", "markdown-editor": "compute",
    "pdf-page-numbers": "job", "signature-extractor": "job", "browser-mockup": "job",
    "laptop-mockup": "job", "phone-mockup": "job", "circle-crop": "job", "batch-crop": "job",
}
FILE_ACCEPTS = {"image", "pdf", "video", "audio", "zip", "font", "any", "svg"}
FILE_CATEGORIES = {"images", "pdf", "media", "files"}


def parse_jellykit(source: str) -> dict:
    starts = [m.start() for m in re.finditer(r'\{\s*\n\s*id: "[a-z0-9-]+",\s*\n\s*name:', source)]
    entries = {}
    for index, start in enumerate(starts):
        end = starts[index + 1] if index + 1 < len(starts) else start + 4000
        block = source[start:end]

        def field(key, pattern=r'"([^"]*)"'):
            match = re.search(r"\n\s*" + key + r": " + pattern, block)
            return match.group(1) if match else None

        entry = {
            "id": field("id"),
            "name": field("name"),
            "category": field("category"),
            "impl": field("impl"),
            "accepts": re.findall(r'"([a-z0-9-]+)"', field("accepts", r"\[([^\]]*)\]") or ""),
            "alsoIn": re.findall(r'"([a-z0-9-]+)"', field("alsoIn", r"\[([^\]]*)\]") or ""),
            "preset": field("preset", r"(\{[^\n]*\})"),
            "multiple": bool(re.search(r"\n\s*multiple: !0", block[:1500])),
        }
        # Category objects share the id/name shape; skip them.
        if entry["id"] in CATEGORY_IDS and entry["category"] is None:
            continue
        entries[entry["id"]] = entry
    return entries


def impl_for(slug, jk_entry, category):
    if jk_entry and jk_entry.get("impl"):
        return jk_entry["impl"]
    if category == "utilities" and slug.endswith("-converter") and any(w in slug for w in UNIT_WORDS):
        return "unit-converter"
    if SOCIAL_SIZE.match(slug):
        return "social-image-maker"
    return slug


def kind_for(slug, jk_entry, category, impl):
    if impl == "social-image-maker":
        return "job"
    if slug in KIND_OVERRIDES:
        return KIND_OVERRIDES[slug]
    if WORKSPACE.search(slug):
        return "workspace"
    accepts = set(jk_entry["accepts"]) if jk_entry else set()
    if accepts & FILE_ACCEPTS or (not accepts and category in FILE_CATEGORIES):
        return "job"
    return "compute"


def main() -> None:
    jk = parse_jellykit(JK_REGISTRY.read_text())
    bb = {entry["slug"]: entry for entry in json.loads(BB_TOOLS.read_text())}
    lu_tools = json.loads(LU_CATALOG.read_text())["tools"]
    lu = {tool["slug"]: tool for tool in lu_tools}

    # Fuzzy matches from the earlier research, kept only when reasonably close.
    candidates = {}
    if MATCHES.exists():
        for line in MATCHES.read_text().splitlines():
            parts = [part.strip() for part in line.split("|")]
            if len(parts) < 4:
                continue
            match = re.match(r"BB: ([a-z0-9-]+) \(.*\) ([\d.]+)", parts[3])
            if match and float(match.group(2)) >= 25:
                candidates.setdefault(match.group(1), parts[0])

    rows = []
    for slug in sorted(set(jk) | set(bb)):
        j, b = jk.get(slug), bb.get(slug)
        category = (b or {}).get("category") or (j or {}).get("category") or ""
        if category == "career":
            category = "business"
        impl = impl_for(slug, j, category)
        existing = slug if slug in lu else ""
        candidate = "" if existing else candidates.get(slug, "")
        rows.append({
            "slug": slug,
            "name": (b or {}).get("name") or (j or {}).get("name") or slug,
            "category": category,
            "also_in": " ".join((j or {}).get("alsoIn", [])),
            "sources": "+".join(s for s, present in (("bb", b), ("jk", j)) if present),
            "proposed_kind": kind_for(slug, j, category, impl),
            "proposed_impl": impl,
            "jk_preset": (j or {}).get("preset") or "",
            "accepts": " ".join((j or {}).get("accepts", [])),
            "multiple_files": "yes" if (j or {}).get("multiple") else "",
            "liteutils_slug": existing or candidate,
            "status": "exists" if existing else ("exists-renamed" if candidate else "new"),
        })

    covered = {row["liteutils_slug"] for row in rows if row["liteutils_slug"]}
    for tool in lu_tools:
        if tool["slug"] in covered:
            continue
        rows.append({
            "slug": tool["slug"],
            "name": tool["name"],
            "category": OLD_TO_NEW_CATEGORY[tool["primaryCategory"]],
            "also_in": "",
            "sources": "liteutils",
            "proposed_kind": "job" if tool["inputMode"] in ("files", "files+text") else "compute",
            "proposed_impl": tool["slug"],
            "jk_preset": "",
            "accepts": "",
            "multiple_files": "",
            "liteutils_slug": tool["slug"],
            "status": "liteutils-only",
        })

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    impls = defaultdict(list)
    for row in rows:
        impls[row["proposed_impl"]].append(row["slug"])
    print(f"wrote {OUT.relative_to(ROOT)}: {len(rows)} entries, {len(impls)} implementations")
    print("status:", dict(Counter(row["status"] for row in rows)))
    print("kind:", dict(Counter(row["proposed_kind"] for row in rows)))


if __name__ == "__main__":
    main()
