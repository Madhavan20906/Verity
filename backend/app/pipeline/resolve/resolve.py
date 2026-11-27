"""
Top-level resolution orchestrator (§7.5).
Runs all three indexes concurrently and returns the best match + verdict.
"""
from __future__ import annotations
import asyncio
from ...models.schemas import ParsedReference, SourceMatch
from ...models.verdicts import SourceVerdict
from . import crossref, openalex, semantic_scholar
from .matcher import pick_best, apply_doi_verdict
import structlog

log = structlog.get_logger()


async def resolve(ref: ParsedReference) -> tuple[SourceMatch | None, SourceVerdict, str | None]:
    """
    Returns (match, source_verdict, note).
    note is a human-readable string for METADATA_MISMATCH cases.
    """
    doi = ref.doi

    # 1. DOI fast path
    if doi:
        doi_match = await _doi_lookup_all(doi)
        if doi_match is not None:
            match, verdict, note = apply_doi_verdict(ref, doi_match)
            if verdict in (SourceVerdict.VERIFIED, SourceVerdict.METADATA_MISMATCH):
                return match, verdict, note
        else:
            log.info("resolve.doi_not_found", doi=doi)

    # 2. Title search across all indexes concurrently
    candidates = await _title_search_all(ref)
    return pick_best(ref, candidates)


async def _doi_lookup_all(doi: str) -> SourceMatch | None:
    """Try Crossref first (fastest + authoritative), then others."""
    result = await crossref.lookup_doi(doi)
    if result:
        return result
    # Crossref didn't find it — try OpenAlex and S2 by DOI
    oa_result, _, _ = await asyncio.gather(
        openalex.lookup_doi(doi),
        asyncio.sleep(0),  # padding
        return_exceptions=False,
    )
    if oa_result:
        return oa_result
    s2_result = await semantic_scholar.lookup_doi(doi)
    return s2_result


async def _title_search_all(ref: ParsedReference) -> list[SourceMatch]:
    """Run all three searches concurrently; collect unique candidates."""
    results = await asyncio.gather(
        crossref.search(ref),
        openalex.search(ref),
        semantic_scholar.search(ref),
        return_exceptions=True,
    )
    candidates: list[SourceMatch] = []
    seen_dois: set[str] = set()

    for r in results:
        if isinstance(r, Exception):
            log.warning("resolve.search_error", error=str(r))
            continue
        for c in r:
            key = c.doi or c.id
            if key not in seen_dois:
                seen_dois.add(key)
                candidates.append(c)

    return candidates
