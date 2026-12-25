"""
Support judgment: evidence + NLI + Gemini judge → SupportResult (§7.8).
"""
from __future__ import annotations

import re

import structlog

from ..models.schemas import ClaimSpan, Evidence, SourceMatch, SupportResult
from ..models.verdicts import Confidence, EvidenceBasis, SupportVerdict
from .resolve import outage

log = structlog.get_logger()

# NLI thresholds
_ENTAIL_HIGH = 0.65
_ENTAIL_MED = 0.40
_CONTRA_HIGH = 0.55
_CONTRA_MED = 0.35
_NLI_TRUST = 0.60  # above this, skip LLM


def _nli_to_verdict(nli: dict[str, float]) -> tuple[SupportVerdict, Confidence]:
    e = nli.get("entailment", 0)
    c = nli.get("contradiction", 0)
    if c >= _CONTRA_HIGH:
        return SupportVerdict.CONTRADICTED, Confidence.HIGH if c > 0.75 else Confidence.MEDIUM
    if c >= _CONTRA_MED:
        return SupportVerdict.CONTRADICTED, Confidence.LOW
    if e >= _ENTAIL_HIGH:
        return SupportVerdict.SUPPORTED, Confidence.HIGH if e > 0.80 else Confidence.MEDIUM
    if e >= _ENTAIL_MED:
        return SupportVerdict.PARTIAL, Confidence.MEDIUM
    return SupportVerdict.UNSUPPORTED, Confidence.LOW


def _pick_best_chunk(
    chunks: list[tuple[str, float]],
    nli_scores: list[dict[str, float]],
) -> tuple[int, SupportVerdict, Confidence]:
    """Return (best_idx, verdict, confidence) based on best NLI signal."""
    best_idx = 0
    best_verdict = SupportVerdict.UNSUPPORTED
    best_conf = Confidence.LOW
    best_signal = 0.0

    for i, (nli, (_, sim)) in enumerate(zip(nli_scores, chunks, strict=False)):
        e = nli.get("entailment", 0)
        c = nli.get("contradiction", 0)
        signal = max(e, c) * (0.7 + 0.3 * sim)  # weight by semantic similarity
        if signal > best_signal:
            best_signal = signal
            best_idx = i
            verdict, conf = _nli_to_verdict(nli)
            best_verdict = verdict
            best_conf = conf

    return best_idx, best_verdict, best_conf


async def _llm_judge(claim: str, title: str, year: int | None, chunks: list[tuple[str, float]], authors: list[str] | None = None,
                     part: str | None = None) -> dict:

    from ..llm.client import generate_json
    from ..llm.prompts import SUPPORT_JUDGE_SYSTEM, SUPPORT_JUDGE_USER

    passages = "\n".join([f"[{i}] {text}" for i, (text, _) in enumerate(chunks)])
    yr = str(year) if year else "n.d."
    try:
        result = await generate_json(
            SUPPORT_JUDGE_SYSTEM,
            SUPPORT_JUDGE_USER.format(claim=claim, title=title, year=yr, passages=passages,
                                      part_line=f'PART TO JUDGE: "{part}"\n' if part else "",
                                      authors="; ".join((authors or [])[:3]) or "unknown authors"),
        )
        return result if isinstance(result, dict) else {}
    except Exception as e:
        log.warning("support.llm_error", error=str(e))
        outage.report("Gemini", e)  # a judging outage must read as "couldn't check", never as "nothing fits"
        return {}


def _squash(text: str) -> str:
    """Compare quotes on letters and digits only, so curly quotes, dashes and line breaks don't matter."""
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def _in_source(quote: str, chunks: list[tuple[str, float]]) -> bool:
    """Every sentence of the quote must appear word for word (the judge may join sentences from one source)."""
    source = " ".join(_squash(text) for text, _ in chunks)
    parts = [_squash(p) for p in re.split(r"(?<=[.!?])\s+", quote)]
    return any(parts) and all(p in source for p in parts if p)


_NEGATION = re.compile(r"\b(?:not|no|never|neither|nor|none|nothing|without|cannot|\w+n t)\b")


def _negations(squashed: str) -> int:
    return len(_NEGATION.findall(squashed))


def _expand_quote(quote: str, chunks: list[tuple[str, float]]) -> tuple[str, bool]:
    """Widen a verified quote to the full source sentence(s) it was cut from, so a reader sees the whole sentence.
    Returns (full text, dropped_negation): True when the cut left out a "not", e.g. a quote of "associated with
    autism" from "not associated with autism". Assumes _in_source(quote, chunks) already passed."""
    sentences = [t for text, _ in chunks for t in re.split(r"(?<=[.!?])\s+", text) if t.strip()]
    squashed = [_squash(t) for t in sentences]
    found: list[str] = []
    dropped = False
    for part in (_squash(p) for p in re.split(r"(?<=[.!?])\s+", quote)):
        if not part:
            continue
        # The shortest run of consecutive source sentences that contains this part of the quote.
        span = next(((i, j) for n in range(1, 4) for i in range(len(sentences))
                     for j in [i + n] if j <= len(sentences) and part in " ".join(squashed[i:j])), None)
        if span is None:
            return quote, False
        full = " ".join(sentences[span[0]:span[1]])
        dropped = dropped or _negations(_squash(full)) > _negations(part)
        if full not in found:
            found.append(full)
    return (" ".join(found) or quote), dropped


_VERDICT_STR_MAP = {
    "SUPPORTED": SupportVerdict.SUPPORTED,
    "PARTIAL": SupportVerdict.PARTIAL,
    "UNSUPPORTED": SupportVerdict.UNSUPPORTED,
    "CONTRADICTED": SupportVerdict.CONTRADICTED,
}


async def judge_support(
    claim: ClaimSpan,
    match: SourceMatch | None,
    abstract: str | None = None,
    oa_pdf_url: str | None = None,
    part: str | None = None,
) -> SupportResult:
    """
    Full support pipeline for one (claim, source) pair. `part` is this source's share of a multi-citation
    sentence (link_claims.claim_part): evidence is ranked and scored against it, and the judge sees both.
    """
    if not match:
        return SupportResult(
            claim_id=claim.claim_id,
            verdict=SupportVerdict.NO_ACCESS,
            confidence=Confidence.LOW,
            evidence=None,
            explanation="Source not found — cannot verify claim support.",
        )

    from .evidence import retrieve_evidence
    from .nli import score_pairs_async

    doi = match.doi
    # Retrieve top-k evidence chunks
    target = part or claim.text
    chunks, basis = await retrieve_evidence(
        claim=target,
        doi=doi,
        abstract=abstract,
        oa_pdf_url=oa_pdf_url,
    )

    if not chunks:
        return SupportResult(
            claim_id=claim.claim_id,
            verdict=SupportVerdict.NO_ACCESS,
            confidence=Confidence.LOW,
            evidence=None,
            explanation="No accessible text found for this source.",
        )

    # NLI scoring of top chunks
    from ..config import get_settings
    local = get_settings().local_models
    pairs = [(text, target) for text, _ in chunks]
    nli_scores = await score_pairs_async(pairs) if local else [{} for _ in pairs]

    best_idx, verdict, confidence = _pick_best_chunk(chunks, nli_scores)
    best_text, _ = chunks[best_idx]
    best_nli = nli_scores[best_idx]

    # Only confident support skips Gemini. NLI "contradictions" often come from background sentences
    # ("It has been suggested that X causes Y"), so a contradiction always gets a second opinion.
    use_llm = not (verdict == SupportVerdict.SUPPORTED and best_nli.get("entailment", 0) >= _NLI_TRUST)

    explanation = ""
    judged = False
    if use_llm:
        if get_settings().gemini_api_key:
            llm_result = await _llm_judge(
                claim=claim.text,
                title=match.title,
                year=match.year,
                chunks=chunks,
                authors=match.authors,
                part=part,
            )
            if llm_result:
                judged = True
                verdict = _VERDICT_STR_MAP.get(llm_result.get("verdict", ""), SupportVerdict.NEEDS_REVIEW)
                confidence = Confidence.MEDIUM
                explanation = llm_result.get("explanation", "")
                llm_quote = str(llm_result.get("quote") or "")
                if len(llm_quote) > 15:
                    if _in_source(llm_quote, chunks):
                        best_text, dropped_not = _expand_quote(llm_quote, chunks)
                        if dropped_not:
                            # A quote cut just after a "not" reverses the source; the full sentence is shown instead.
                            log.warning("support.quote_dropped_negation", claim_id=claim.claim_id)
                            verdict, confidence = SupportVerdict.NEEDS_REVIEW, Confidence.LOW
                            explanation = ("The AI judge's quote leaves out a negation from the source sentence, "
                                           "so this claim needs a human check. The full sentence is shown.")
                    else:
                        # The judge cited words the source doesn't contain, so its verdict can't be trusted.
                        log.warning("support.quote_not_in_source", claim_id=claim.claim_id)
                        verdict, confidence = SupportVerdict.NEEDS_REVIEW, Confidence.LOW
                        explanation = ("The AI judge quoted text that does not appear in the source, "
                                       "so this claim needs a human check. The closest passage is shown.")
                elif verdict != SupportVerdict.UNSUPPORTED:
                    # A finding needs a quote behind it. "Nothing here says that" is the one that can't have one.
                    verdict, confidence = SupportVerdict.NEEDS_REVIEW, Confidence.LOW
                    explanation = ("The AI judge gave no quote to back its answer, so this claim needs a human check. "
                                   "The closest passage is shown.")

    if local and use_llm and not judged and verdict == SupportVerdict.CONTRADICTED:
        # Never accuse on NLI alone.
        verdict, confidence = SupportVerdict.NEEDS_REVIEW, Confidence.LOW
        explanation = "A passage may conflict with this claim, but it could not be double-checked; read it and decide."

    if not local and not judged:
        # No NLI to fall back on: abstain rather than report UNSUPPORTED.
        verdict, confidence = SupportVerdict.NEEDS_REVIEW, Confidence.LOW
        explanation = "Automatic judging is unavailable right now; read the quoted passage and decide."

    if basis == EvidenceBasis.ABSTRACT_ONLY and confidence == Confidence.HIGH:
        confidence = Confidence.MEDIUM  # an abstract is a summary: never high confidence (promised on /about)

    if not explanation:
        v_desc = {
            SupportVerdict.SUPPORTED: "A passage directly supports this claim.",
            SupportVerdict.PARTIAL: "A passage partially supports this claim, but key details differ.",
            SupportVerdict.UNSUPPORTED: "No passage found that establishes this claim.",
            SupportVerdict.CONTRADICTED: "A passage contradicts this claim.",
        }
        explanation = v_desc.get(verdict, "")

    evidence = Evidence(
        quote=best_text[:600],  # the full source sentence(s), see _expand_quote
        location="",  # the basis tag already says where the quote came from; rank order means nothing to a reader
        basis=basis,
        nli=best_nli or None,  # None when the NLI model did not run
        quote_verified=_in_source(best_text, chunks),  # checked against the source text, not a similarity score
    )

    return SupportResult(
        claim_id=claim.claim_id,
        verdict=verdict,
        confidence=confidence,
        evidence=evidence,
        explanation=explanation,
    )
