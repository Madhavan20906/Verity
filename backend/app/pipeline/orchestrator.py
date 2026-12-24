"""
Pipeline orchestrator: ingest → sections → parse_refs → link_claims →
resolve → retraction → (evidence → support in Phase 3) → aggregate (§7.11).
Emits SSE events via an async callback.
"""
from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path

import structlog

from ..config import get_settings
from ..models.schemas import CitationResult, Job, ParsedReference
from ..models.verdicts import Confidence, SourceVerdict, SupportVerdict
from ..store.db import append_event, get_job, update_job
from .aggregate import build_summary, sort_by_severity
from .ingest import IngestResult, ingest
from .link_claims import claim_part, link_claims, unlisted_citations
from .parse_refs import parse_references
from .resolve import outage
from .resolve.crossref import FULL_RETRACTION
from .resolve.matcher import same_paper
from .resolve.resolve import IndexesUnavailable, resolve
from .retraction import check_retraction
from .sections import find_reference_section, find_reference_section_llm
from .support import judge_support

log = structlog.get_logger()

EventEmitter = Callable[[str, dict], Awaitable[None]]


async def _noop_emit(event_type: str, payload: dict) -> None:
    pass


async def run_pipeline(
    job_id: str,
    path: Path | None = None,
    raw_text: str | None = None,
    emit: EventEmitter = _noop_emit,
) -> Job:
    settings = get_settings()
    event_counter = 0

    async def emit_event(event_type: str, payload: dict) -> None:
        nonlocal event_counter
        event_counter += 1
        await append_event(job_id, event_counter, event_type, payload)
        await emit(event_type, payload)

    # Mark running
    job_data = await get_job(job_id)
    if not job_data:
        raise RuntimeError(f"Job {job_id} not found")

    job_data["status"] = "running"
    await update_job(job_id, job_data)
    await emit_event("job.started", {"job_id": job_id})

    try:
        # 1. Ingest
        result: IngestResult = ingest(path=path, raw_text=raw_text)
        if result.error:
            raise ValueError(result.error)

        text = result.text
        word_count = len(text.split())

        if word_count > settings.max_words:
            raise ValueError(f"Essay too long ({word_count} words; max {settings.max_words})")

        await emit_event("ingest.done", {"words": word_count, "pages": result.pages})

        # 2. Section detection
        body, refs_block = find_reference_section(text)
        if not refs_block:
            body, refs_block = await find_reference_section_llm(text)

        # 3. Parse references
        refs: list[ParsedReference] = await parse_references(refs_block, use_llm=bool(settings.gemini_api_key))

        if len(refs) > settings.max_references:
            refs = refs[:settings.max_references]

        await emit_event("refs.parsed", {
            "count": len(refs),
            "refs": [{"ref_id": r.ref_id, "raw": r.raw[:80], "doi": r.doi} for r in refs],
        })

        # 4. Link claims
        claims, uncited = link_claims(body, refs)
        job_data["uncited"], job_data["unlisted"] = uncited, unlisted_citations(body, refs)
        # Save the body now so the report can typeset the essay while citations stream in.
        job_data["text"] = body
        await update_job(job_id, job_data)
        await emit_event("claims.linked", {
            "count": len(claims),
            "uncited": uncited,
            "claims": [c.model_dump() for c in claims],
        })

        # 5. Resolve each reference (concurrent, bounded)
        sem = asyncio.Semaphore(settings.max_concurrent_citations)
        degraded: set[str] = set()
        if any(not r.parsed for r in refs):
            degraded.add("Gemini (reference reading)")

        async def process_ref(ref: ParsedReference) -> CitationResult:
            async with sem, _tracked(degraded):
                ref_claims = [c for c in claims if ref.ref_id in c.ref_ids]

                abstract: str | None = None
                oa_pdf_url: str | None = None
                note: str | None = None
                try:
                    match, source_verdict, note, abstract, oa_pdf_url = await resolve(ref)
                except IndexesUnavailable as e:
                    log.warning("orchestrator.indexes_unavailable", ref_id=ref.ref_id)
                    match, source_verdict, note = None, SourceVerdict.COULD_NOT_CHECK, e.note
                except Exception as e:
                    log.error("orchestrator.resolve_error", ref_id=ref.ref_id, error=str(e))
                    match, source_verdict = None, SourceVerdict.COULD_NOT_CHECK

                await emit_event("citation.resolved", {
                    "ref_id": ref.ref_id,
                    "source_verdict": str(source_verdict),
                    "match": match.model_dump() if match else None,
                })

                # 6. Retraction check
                retraction = None
                # A wrong detail (e.g. the year) must not hide a retraction, but a retracted lookalike must not brand another paper.
                if match and same_paper(ref, match):
                    retraction = await check_retraction(ref, match)
                    if retraction and retraction.get("type") in FULL_RETRACTION:
                        source_verdict = SourceVerdict.RETRACTED  # an expression of concern is a notice, not a retraction

                # Support verdicts: retrieve evidence + NLI + Gemini judge
                support = []
                # Never judge a claim against a paper whose title and lead author both differ: it is another paper.
                other_paper = bool(match and {"title", "first_author"} <= match.field_diffs.keys())
                if ref_claims and match and not other_paper and source_verdict in (
                    SourceVerdict.VERIFIED, SourceVerdict.METADATA_MISMATCH
                ):
                    support_coros = [
                        judge_support(claim, match, abstract=abstract, oa_pdf_url=oa_pdf_url, part=claim_part(claim.text, ref))
                        for claim in ref_claims
                    ]
                    support = list(await asyncio.gather(*support_coros, return_exceptions=False))
                else:
                    for claim in ref_claims:
                        support.append(_stub_support(claim.claim_id, source_verdict))

                # Support verdicts travel with "done", so a claim's mark never shows a tick before support is judged.
                await emit_event("citation.done", {
                    "ref_id": ref.ref_id,
                    "source_verdict": str(source_verdict),
                    "support": [s.model_dump() for s in support],
                })

                return CitationResult(
                    ref=ref,
                    claims=ref_claims,
                    match=match,
                    source_verdict=source_verdict,
                    retraction=retraction,
                    support=support,
                    note=note,
                )

        citation_results = await asyncio.gather(*[process_ref(r) for r in refs])
        results = sort_by_severity(list(citation_results))

        summary = build_summary(results)
        summary.uncited = len(uncited)
        await emit_event("job.completed", {"summary": summary.model_dump()})

        job_data.update({
            "status": "completed",
            "words": word_count,
            "pages": result.pages,
            "summary": summary.model_dump(),
            "results": [r.model_dump() for r in results],
            "degraded_sources": sorted(degraded),
        })
        await update_job(job_id, job_data)

        from ..models.schemas import Job as JobModel
        return JobModel(**job_data)

    except Exception as e:
        log.error("orchestrator.error", job_id=job_id, error=str(e))
        await emit_event("job.error", {"stage": "pipeline", "message": str(e)})
        job_data["status"] = "error"
        job_data["error"] = str(e)
        await update_job(job_id, job_data)
        raise


@asynccontextmanager
async def _tracked(degraded: set[str]) -> AsyncIterator[None]:
    with outage.track() as failed:
        yield
    degraded |= failed


_STUB_REASON = {
    SourceVerdict.COULD_NOT_CHECK: "A service Verity depends on didn't respond during this check, so this reference couldn't be looked up. Run the check again later.",
    SourceVerdict.NOT_FOUND: "No record of this paper was found in the scholarly indexes, so there is nothing to check the claim against.",
    SourceVerdict.RETRACTED: "The paper was retracted, so its findings cannot support this claim.",
    SourceVerdict.METADATA_MISMATCH: "The record Verity found has a different title and lead author, so it is probably another paper and the claim wasn't checked against it.",
}


def _stub_support(claim_id: str, source_verdict: SourceVerdict):
    """Fallback for unresolved, retracted or non-journal sources."""
    from ..models.schemas import SupportResult
    return SupportResult(
        claim_id=claim_id,
        verdict=SupportVerdict.NO_ACCESS,
        confidence=Confidence.LOW,
        evidence=None,
        explanation=_STUB_REASON.get(source_verdict, "Books, reports and webpages can't be read automatically; check this one by hand."),
    )
