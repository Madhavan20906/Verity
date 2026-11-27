#!/usr/bin/env python
"""
CLI: verity-resolve "<reference string>"

Usage:
  python scripts/verity_resolve.py "Smith, J. (2020). Some title. Nature, 123, 45-50. doi:10.1038/s41586-020-00001-x"

Requires:
  CROSSREF_MAILTO, OPENALEX_MAILTO env vars (and optionally SEMANTIC_SCHOLAR_API_KEY)
  Run from D:\\verity\\backend with the venv activated.
"""
import sys
import asyncio
import os
from pathlib import Path

# Allow running from project root
sys.path.insert(0, str(Path(__file__).parent.parent))

os.environ.setdefault("CROSSREF_MAILTO", "verity@example.com")
os.environ.setdefault("OPENALEX_MAILTO", "verity@example.com")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./data/resolve_cache.db")


def _quick_parse(raw: str) -> dict:
    """
    Minimal reference parser for the CLI.
    Handles: Author(s). (Year). Title. Journal. doi:...
    Good enough for manual testing; full LLM parse comes in Phase 2.
    """
    import re
    result: dict = {"ref_type": "journal", "title": None, "authors": [], "year": None, "venue": None}

    # Extract year
    m = re.search(r"\((\d{4})\)", raw)
    if m:
        result["year"] = int(m.group(1))

    # Detect book/report types
    book_signals = ["university press", "press.", " ed.", "edition", "routledge", "springer", "wiley", "elsevier", "published by"]
    if any(s in raw.lower() for s in book_signals):
        result["ref_type"] = "book"

    # Extract title (text between first ". " after year and next ". ")
    # e.g. "Smith (2020). Title here. Journal name."
    title_match = re.search(r"\(\d{4}\)\.\s+(.+?)(?:\.\s+[A-Z]|\. doi:|$)", raw)
    if title_match:
        result["title"] = title_match.group(1).strip().rstrip(".")

    # Extract first author surname
    author_match = re.match(r"([A-Za-z\-]+),?\s+[A-Z]", raw)
    if author_match:
        result["authors"] = [author_match.group(1)]

    return result


async def _resolve(raw: str) -> None:
    from app.store.db import init_db
    from app.config import get_settings
    from app.pipeline.resolve.resolve import resolve
    from app.pipeline.retraction import check_retraction
    from app.models.schemas import ParsedReference
    from app.util.text import extract_doi

    settings = get_settings()
    await init_db(settings.database_url)

    doi = extract_doi(raw)
    ref = ParsedReference(
        ref_id="CLI",
        raw=raw,
        doi=doi,
        **_quick_parse(raw),
    )

    print(f"\n📄 Reference: {raw[:100]}{'...' if len(raw) > 100 else ''}")
    if ref.doi:
        print(f"   DOI detected: {ref.doi}")

    match, verdict, note, _abstract, _oa_url = await resolve(ref)
    retraction = await check_retraction(ref, match) if match else None

    _print_result(match, verdict, note, retraction)

    # Close DB so the process exits cleanly
    from app.store.db import _conn
    if _conn:
        await _conn.close()


def _print_result(match, verdict, note, retraction) -> None:
    COLORS = {
        "VERIFIED": "\033[92m",
        "METADATA_MISMATCH": "\033[93m",
        "NOT_FOUND": "\033[91m",
        "RETRACTED": "\033[31m",
        "UNVERIFIABLE_TYPE": "\033[90m",
    }
    RESET = "\033[0m"
    color = COLORS.get(str(verdict), "")
    icon = {"VERIFIED": "✅", "METADATA_MISMATCH": "⚠️", "NOT_FOUND": "❌", "RETRACTED": "🚫", "UNVERIFIABLE_TYPE": "❓"}.get(str(verdict), "?")

    print(f"\n{icon} Verdict: {color}{verdict}{RESET}")
    if note:
        print(f"   Note: {note}")

    if match:
        print(f"\n   Found:  {match.title[:80]}")
        print(f"   Source: {match.source} | Score: {match.score:.2f}")
        print(f"   URL:    {match.url}")
        if match.field_diffs:
            print(f"   Diffs:  {match.field_diffs}")

    if retraction:
        print(f"\n   ⚠️  RETRACTION NOTICE: type={retraction['type']}, source={retraction['source']}")
        if retraction.get("url"):
            print(f"      Notice: {retraction['url']}")


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python scripts/verity_resolve.py \"<reference string>\"")
        sys.exit(1)
    raw = " ".join(sys.argv[1:])
    asyncio.run(_resolve(raw))


if __name__ == "__main__":
    main()
