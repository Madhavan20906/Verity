"""
Reference parsing: split the reference block into entries, then
extract fields via regex + LLM (§7.3).
"""
from __future__ import annotations

import json
import re

import structlog
from rapidfuzz.fuzz import partial_ratio

from ..models.schemas import ParsedReference
from ..util.normalize import norm_text
from ..util.text import extract_doi

log = structlog.get_logger()

# Numbered reference starters: [1], 1., 1)
_NUMBERED_RE = re.compile(r"(?m)^(?:\[?\d+\]?\.?\s+|\d+\.\s+)")
# DOI pattern
_URL_RE = re.compile(r"https?://\S+")

_BOOK_SIGNALS = {"press", "publisher", "edition", "ed.", "volume", "vol.", "springer", "wiley",
                 "elsevier", "routledge", "cambridge", "oxford", "harvard", "mit press",
                 "academic press", "guilford", "sage publications", "jossey-bass"}
_THESIS_SIGNALS = {"dissertation", "thesis", "phd", "doctoral", "master's", "unpublished"}
_WEB_SIGNALS = {"http://", "https://", "retrieved from", "accessed", "www."}
_REPORT_SIGNALS = {"report", "technical report", "working paper", "white paper", "government", "policy brief"}
_CONF_SIGNALS = {"proceedings", "conference", "symposium", "workshop", "annual meeting", "acm", "ieee", "icml", "neurips", "iclr", "cvpr", "aaai"}
_PREPRINT_SIGNALS = {"arxiv", "biorxiv", "medrxiv", "ssrn", "psyarxiv", "preprint"}


def _classify_type(raw: str) -> str:
    r = raw.lower()
    if any(s in r for s in _PREPRINT_SIGNALS):
        return "preprint"
    if any(s in r for s in _CONF_SIGNALS):
        return "conference"
    if any(s in r for s in _THESIS_SIGNALS):
        return "thesis"
    if any(s in r for s in _WEB_SIGNALS):
        return "web"
    if any(s in r for s in _REPORT_SIGNALS):
        return "report"
    if any(s in r for s in _BOOK_SIGNALS):
        return "book"
    return "journal"  # default


def split_references(refs_block: str) -> list[str]:
    """Split the reference block into individual reference strings."""
    # Try numbered splitting first
    if _NUMBERED_RE.search(refs_block):
        entries = _NUMBERED_RE.split(refs_block)
        return [e.strip() for e in entries if e.strip() and len(e.strip()) > 10]

    # Blank-line splitting
    entries = re.split(r"\n{2,}", refs_block)
    if len(entries) > 1:
        return [e.strip().replace("\n", " ") for e in entries if e.strip() and len(e.strip()) > 10]

    # Hanging indent heuristic: new entry starts at column 0 after a line ending with no punct
    lines = refs_block.splitlines()
    current: list[str] = []
    result: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            if current:
                result.append(" ".join(current))
                current = []
            continue
        # New entry if line starts at col 0 and looks like an author
        if not line.startswith(" ") and not line.startswith("\t") and current:
            result.append(" ".join(current))
            current = [stripped]
        else:
            current.append(stripped)
    if current:
        result.append(" ".join(current))

    return [r for r in result if len(r) > 10]


def _regex_parse(raw: str) -> dict:
    """Fast regex extraction of common fields."""
    result: dict = {
        "doi": extract_doi(raw),
        "url": None,
        "ref_type": _classify_type(raw),
    }

    # Year
    m = re.search(r"\((\d{4}[a-z]?)\)", raw)
    if m:
        year_str = m.group(1).rstrip("abcdefghijklmnopqrstuvwxyz")
        try:
            result["year"] = int(year_str)
        except ValueError:
            pass

    # URL (if no DOI)
    if not result["doi"]:
        um = _URL_RE.search(raw)
        if um:
            result["url"] = um.group()

    return result


async def _llm_parse_batch(batch: list[tuple[str, str]]) -> list[dict]:
    """
    Call Gemini to parse a batch of references.
    batch = [(ref_id, raw), ...]
    Returns list of dicts matching the ParsedReference schema fields.
    """
    from ..llm.client import generate_json
    from ..llm.prompts import REF_PARSER_SYSTEM, REF_PARSER_USER

    refs_json = json.dumps([{"ref_id": rid, "raw": raw} for rid, raw in batch])
    try:
        result = await generate_json(REF_PARSER_SYSTEM, REF_PARSER_USER.format(refs_json=refs_json))
        if isinstance(result, list):
            return result
    except Exception as e:
        log.warning("parse_refs.llm_error", error=str(e))
    return []


def _validate_llm_title(raw: str, llm_title: str | None) -> tuple[str | None, float]:
    """Accept LLM title if it's a fuzzy substring of raw; else reject."""
    if not llm_title:
        return None, 0.5
    score = partial_ratio(norm_text(llm_title.lower()), norm_text(raw.lower()))
    if score >= 90:
        return llm_title, 1.0
    return None, 0.6  # title rejected — lower confidence


async def parse_references(
    refs_block: str,
    use_llm: bool = True,
) -> list[ParsedReference]:
    """Full pipeline: split → regex → LLM → merge → validate."""
    raw_entries = split_references(refs_block)
    if not raw_entries:
        return []

    # Cap at max_references
    from ..config import get_settings
    max_refs = get_settings().max_references
    raw_entries = raw_entries[:max_refs]

    # Build ID and regex parse for each
    refs: list[ParsedReference] = []
    llm_batch: list[tuple[str, str]] = []

    for i, raw in enumerate(raw_entries):
        ref_id = f"R{i+1}"
        regex_data = _regex_parse(raw)
        refs.append(ParsedReference(
            ref_id=ref_id,
            raw=raw,
            ref_type=regex_data.get("ref_type", "journal"),
            doi=regex_data.get("doi"),
            url=regex_data.get("url"),
            year=regex_data.get("year"),
            parse_confidence=0.7,
        ))
        llm_batch.append((ref_id, raw))

    if use_llm and llm_batch:
        # Batch in groups of 10
        llm_results: list[dict] = []
        for start in range(0, len(llm_batch), 10):
            chunk = llm_batch[start:start + 10]
            llm_results.extend(await _llm_parse_batch(chunk))

        llm_by_id = {r["ref_id"]: r for r in llm_results if isinstance(r, dict) and "ref_id" in r}

        for ref in refs:
            llm = llm_by_id.get(ref.ref_id, {})
            if not llm:
                continue

            validated_title, confidence = _validate_llm_title(ref.raw, llm.get("title"))
            ref.title = validated_title
            ref.parse_confidence = confidence

            authors = llm.get("authors") or []
            ref.authors = [a for a in authors if isinstance(a, str) and a.strip()]

            if not ref.year and llm.get("year"):
                try:
                    ref.year = int(llm["year"])
                except (TypeError, ValueError):
                    pass

            if not ref.doi and llm.get("doi"):
                ref.doi = extract_doi(llm["doi"]) or llm["doi"]

            if not ref.url and llm.get("url"):
                ref.url = llm["url"]

            ref.venue = llm.get("venue")

            # LLM type overrides regex if present and valid
            llm_type = llm.get("ref_type", "")
            if llm_type in {"journal","conference","preprint","book","chapter","web","report","thesis","dataset","other"}:
                ref.ref_type = llm_type

    return refs
