"""
"Read it before you cite it": on request, help fix one flagged citation.

- NOT_FOUND: search Crossref and OpenAlex for real papers that support the claim.
- CONTRADICTED / UNSUPPORTED / PARTIAL: suggest wording that says only what the verified quote says.

Every paper comes from an index response, never from Gemini. No verified quote, no rewrite.
An index or Gemini failure is reported as "couldn't check", never as "nothing exists".
"""
from __future__ import annotations

import asyncio
import re
from datetime import UTC, datetime
from typing import Any, Literal

import structlog

from ..llm.prompts import (
    FIND_SOURCE_QUERY_SYSTEM,
    FIND_SOURCE_QUERY_USER,
    REWRITE_SYSTEM,
    REWRITE_USER,
)
from ..models.schemas import CitationResult, ClaimSpan, ParsedReference, SourceMatch
from ..models.verdicts import SourceVerdict, SupportVerdict
from .resolve import crossref, openalex, outage
from .resolve.resolve import _abstract_fallback
from .retraction import check_retraction
from .support import judge_support

log = structlog.get_logger()

Kind = Literal["find", "rewrite"]
REWRITABLE = {SupportVerdict.CONTRADICTED, SupportVerdict.UNSUPPORTED, SupportVerdict.PARTIAL}
_FITS = {SupportVerdict.SUPPORTED: 0, SupportVerdict.PARTIAL: 1}
_MAX_CANDIDATES = 5  # papers read per repair: each costs an abstract lookup and a Gemini judgment
_MAX_PAPERS = 3

COULD_NOT_CHECK = ("A service Verity depends on didn't respond, so it can't say whether a fitting paper exists. "
                   "Try again in a few minutes.")
NO_PAPER = ("None of the papers Verity found in Crossref and OpenAlex clearly supports this claim. "
            "Reword the claim to match a source you have read, or remove it.")
NO_QUOTE = ("There is no verified quote from this source, so Verity won't suggest new wording. "
            "Read the paper and rewrite the sentence yourself.")
NO_FAITHFUL_REWRITE = ("Verity couldn't write a version that sticks to the quote. "
                       "Use the quote to rewrite the sentence yourself.")


def kind_for(result: CitationResult) -> Kind | None:
    if result.source_verdict == SourceVerdict.NOT_FOUND and result.claims:
        return "find"
    if any(s.verdict in REWRITABLE for s in result.support):
        return "rewrite"
    return None


def _done(ref_id: str, kind: Kind, status: str, message: str = "", **extra: Any) -> dict:
    return {"ref_id": ref_id, "kind": kind, "status": status, "message": message,
            "created_at": datetime.now(UTC).isoformat(), "papers": [], "rewrites": [], **extra}


async def run(result: CitationResult) -> dict:
    kind = kind_for(result)
    if kind == "find":
        return await find_sources(result)
    if kind == "rewrite":
        return await rewrite_claims(result)
    raise ValueError("nothing to repair")


# ── Find real sources ────────────────────────────────────────────────────────────

async def _queries(claim: str) -> list[str] | None:
    from ..llm.client import generate_json
    try:
        raw = await generate_json(FIND_SOURCE_QUERY_SYSTEM, FIND_SOURCE_QUERY_USER.format(claim=claim))
    except Exception as e:
        log.warning("repair.query_error", error=str(e))
        return None
    if isinstance(raw, dict):
        raw = next((v for v in raw.values() if isinstance(v, list)), [])
    queries = [q.strip()[:120] for q in raw if isinstance(q, str) and q.strip()] if isinstance(raw, list) else []
    return queries[:3] or None


def _query_ref(q: str) -> ParsedReference:
    return ParsedReference(ref_id="Q", raw=q, title=q, authors=[], ref_type="journal")


def _candidates(batches: list[list[SourceMatch]]) -> list[SourceMatch]:
    """Interleave the result lists (best hit of each query first), keep one per DOI, skip retraction notices."""
    seen: set[str] = set()
    out: list[SourceMatch] = []
    for i in range(max((len(b) for b in batches), default=0)):
        for batch in batches:
            if i >= len(batch):
                continue
            c = batch[i]
            doi = (c.doi or "").lower()
            if not doi or doi in seen or re.match(r"\s*(retracted|withdrawn)\b", c.title, re.I):
                continue
            seen.add(doi)
            out.append(c)
    return out


async def _search(queries: list[str]) -> list[list[SourceMatch]]:
    """Each query in Crossref and OpenAlex. A failed or throttled search is reported, not mistaken for no results."""
    indexes = (("Crossref", crossref.search), ("OpenAlex", openalex.search))
    jobs = [(name, search(_query_ref(q))) for q in queries for name, search in indexes]
    results = await asyncio.gather(*(j for _, j in jobs), return_exceptions=True)
    batches = []
    for (name, _), r in zip(jobs, results, strict=True):
        if isinstance(r, BaseException):
            log.warning("repair.search_error", index=name, error=str(r))
            outage.report(name)
        else:
            batches.append(r)
    return batches


async def _read(claim: ClaimSpan, ref: ParsedReference, cand: SourceMatch) -> tuple[SourceMatch, Any] | None:
    """Judge one candidate with the same evidence + judge code as a check. None: retracted or unreadable."""
    if await check_retraction(ref, cand):
        return None
    _, abstract, pdf = await openalex.lookup_doi(cand.doi or "")
    abstract = abstract or await _abstract_fallback(cand.doi or "")
    if not abstract and not pdf:
        return None
    return cand, await judge_support(claim, cand, abstract=abstract, oa_pdf_url=pdf)


async def find_sources(result: CitationResult) -> dict:
    ref_id = result.ref.ref_id
    # shortcut: searches for the reference's first claim only; a reference cited for several claims gets one search.
    claim = result.claims[0]
    queries = await _queries(claim.text)
    if not queries:
        return _done(ref_id, "find", "could_not_check", COULD_NOT_CHECK, queries=[])

    with outage.track() as failed:
        candidates = _candidates(await _search(queries))[:_MAX_CANDIDATES]
        read = [r for r in await asyncio.gather(*(_read(claim, result.ref, c) for c in candidates)) if r]

    fitting = sorted(
        (r for r in read if r[1].verdict in _FITS and r[1].evidence and r[1].evidence.quote_verified),
        key=lambda r: _FITS[r[1].verdict],
    )[:_MAX_PAPERS]
    papers = [{
        "title": m.title, "authors": m.authors[:4], "year": m.year, "venue": m.venue, "doi": m.doi,
        "url": f"https://doi.org/{m.doi}", "source": m.source,
        "verdict": s.verdict, "evidence": s.evidence.model_dump(), "explanation": s.explanation,
    } for m, s in fitting]

    if papers:
        note = "Some services didn't respond, so there may be other papers." if failed else ""
        return _done(ref_id, "find", "ok", note, queries=queries, papers=papers)
    unsure = failed or any(s.verdict == SupportVerdict.NEEDS_REVIEW for _, s in read)
    if unsure:
        return _done(ref_id, "find", "could_not_check", COULD_NOT_CHECK, queries=queries)
    return _done(ref_id, "find", "none", NO_PAPER, queries=queries)


# ── Faithful rewrite ─────────────────────────────────────────────────────────────

_NUM = re.compile(r"\d+(?:[.,]\d+)?")


def sticks_to_quote(rewrite: str, quote: str, allowed_years: set[str]) -> bool:
    """A rewrite may not bring in a number the quote doesn't contain (the citation's year excepted)."""
    allowed = set(_NUM.findall(quote)) | allowed_years
    return all(n in allowed for n in _NUM.findall(rewrite))


async def _rewrite(claim: str, citation: str, quote: str) -> str | None:
    from ..llm.client import generate_json
    raw = await generate_json(REWRITE_SYSTEM, REWRITE_USER.format(claim=claim, citation=citation, quote=quote))
    text = raw.get("rewrite") if isinstance(raw, dict) else None
    return text.strip() if isinstance(text, str) and 10 <= len(text.strip()) <= 400 else None


def _citation(claim: ClaimSpan, text: str) -> str:
    """The in-text citation inside the claim, e.g. "(Hviid et al., 2019)", so the rewrite can keep it."""
    m = re.search(r"\([^()]*\d{4}[a-z]?[^()]*\)|\[\d+(?:[,–-]\s*\d+)*\]", text)
    return m.group() if m else "(keep the original citation)"


async def rewrite_claims(result: CitationResult) -> dict:
    ref_id = result.ref.ref_id
    claims = {c.claim_id: c for c in result.claims}
    years = {str(y) for y in (result.ref.year, result.match.year if result.match else None) if y}
    eligible = [s for s in result.support
                if s.verdict in REWRITABLE and s.evidence and s.evidence.quote_verified and s.evidence.quote
                and s.claim_id in claims]
    if not eligible:
        return _done(ref_id, "rewrite", "none", NO_QUOTE)

    rewrites = []
    for s in eligible:
        claim = claims[s.claim_id]
        quote = s.evidence.quote  # type: ignore[union-attr]
        try:
            text = await _rewrite(claim.text, _citation(claim, claim.text), quote)
        except Exception as e:
            log.warning("repair.rewrite_error", error=str(e))
            return _done(ref_id, "rewrite", "could_not_check",
                         "Verity couldn't reach its AI model, so it couldn't suggest wording. Try again in a few minutes.")
        if text and text != claim.text and sticks_to_quote(text, quote, years):
            rewrites.append({"claim_id": s.claim_id, "verdict": s.verdict, "original": claim.text, "rewrite": text,
                             "quote": quote, "source_url": result.match.url if result.match else None})
        else:
            log.info("repair.rewrite_rejected", ref_id=ref_id, claim_id=s.claim_id)

    if not rewrites:
        return _done(ref_id, "rewrite", "none", NO_FAITHFUL_REWRITE)
    return _done(ref_id, "rewrite", "ok", rewrites=rewrites)
