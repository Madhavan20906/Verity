"""
Top-level resolution orchestrator (§7.5).
Runs all three indexes concurrently and returns the best match + verdict.
"""
from __future__ import annotations

import asyncio

import structlog

from ...models.schemas import ParsedReference, SourceMatch
from ...models.verdicts import SourceVerdict
from . import crossref, europepmc, openalex, outage, semantic_scholar
from .matcher import apply_doi_verdict, doi_belongs_elsewhere, pick_best

log = structlog.get_logger()


class IndexesUnavailable(Exception):
    """Too few indexes answered to say that a paper doesn't exist. `note` keeps what was learned anyway
    (a DOI that belongs to another paper)."""

    def __init__(self, note: str | None = None) -> None:
        super().__init__(note or "indexes unavailable")
        self.note = note


async def resolve(ref: ParsedReference) -> tuple[SourceMatch | None, SourceVerdict, str | None, str | None, str | None]:
    """
    Returns (match, source_verdict, note, abstract, oa_pdf_url).
    abstract and oa_pdf_url are used by Phase 3 support judgment.
    """
    doi = ref.doi
    doi_note: str | None = None

    # 1. DOI fast path
    if doi:
        doi_match, abstract, oa_pdf_url = await _doi_lookup_all(doi)
        if doi_match is not None:
            match: SourceMatch | None
            # A DOI that belongs to another paper is ignored: search by title instead, never judge the wrong paper.
            doi_note = doi_belongs_elsewhere(ref, doi_match)
            if doi_note is None:
                match, verdict, note = apply_doi_verdict(ref, doi_match)
                return match, verdict, note, abstract or await _abstract_fallback(doi), oa_pdf_url
        else:
            log.info("resolve.doi_not_found", doi=doi)

    # 2. Title search across all indexes concurrently
    with outage.track() as failed:
        candidates = await _title_search_all(ref)
    match, verdict, note = pick_best(ref, candidates)
    note = doi_note or note
    if doi_note and match is not None and verdict == SourceVerdict.VERIFIED:
        verdict = SourceVerdict.METADATA_MISMATCH  # the paper exists, but the DOI written for it is another paper's
    # Unrelated search hits don't count as an answer: with Crossref down, a poor match is still "couldn't check".
    if match is None and not _searched_enough(ref, failed):
        raise IndexesUnavailable(doi_note)
    # Try to get abstract from OpenAlex if we have a DOI from match
    abstract, oa_url = None, None
    if match and match.doi:
        _, abstract_txt, oa_url = await openalex.lookup_doi(match.doi)
        abstract = abstract_txt or await _abstract_fallback(match.doi)
    return match, verdict, note, abstract, oa_url


def _searched_enough(ref: ParsedReference, failed: set[str]) -> bool:
    """NOT_FOUND needs a readable title, Crossref (the DOI registry) and at least one other index to have answered."""
    if not ref.title and not ref.parsed:
        return False  # the language model was down, so nothing could be searched for
    return "Crossref" not in failed and not {"OpenAlex", "Semantic Scholar"} <= failed


async def _abstract_fallback(doi: str) -> str | None:
    """OpenAlex has no abstract (or refused a shared cloud IP): try Europe PMC, then Semantic Scholar."""
    return await europepmc.get_abstract(doi) or await semantic_scholar.get_abstract(doi)


async def _doi_lookup_all(doi: str) -> tuple[SourceMatch | None, str | None, str | None]:
    """Try Crossref first, then OpenAlex (for abstract + OA URL), then S2.
    Returns (match, abstract, oa_pdf_url)."""
    # OpenAlex gives us abstract + OA PDF URL — always call it for DOI lookups
    oa_match, oa_abstract, oa_pdf_url = await openalex.lookup_doi(doi)

    cr_match = await crossref.lookup_doi(doi)
    if cr_match:
        return cr_match, oa_abstract, oa_pdf_url
    if oa_match:
        return oa_match, oa_abstract, oa_pdf_url
    s2_result = await semantic_scholar.lookup_doi(doi)
    return s2_result, oa_abstract, oa_pdf_url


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

    for name, r in zip(("Crossref", "OpenAlex", "Semantic Scholar"), results, strict=True):
        if isinstance(r, BaseException):
            log.warning("resolve.search_error", error=str(r))
            outage.report(name)
            continue
        for c in r:
            key = c.doi or c.id
            if key not in seen_dois:
                seen_dois.add(key)
                candidates.append(c)

    return candidates
