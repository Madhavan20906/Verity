"""
Evidence retrieval: OA PDF → sentences → embeddings → top-k retrieval (§7.5–7.6).
"""
from __future__ import annotations

import asyncio
import re
from functools import lru_cache

import httpx
import structlog

from ..config import get_settings
from ..models.verdicts import EvidenceBasis

log = structlog.get_logger()

_ABSTRACT_MAX_CHUNKS = 30  # structured abstracts put their findings last, so never cut the tail
_FULLTEXT_MAX_CHUNKS = 400
_FULLTEXT_TOP_K = 5


@lru_cache(maxsize=1)
def _get_embedder():
    from sentence_transformers import SentenceTransformer
    settings = get_settings()
    model = SentenceTransformer(settings.embedding_model)
    return model


def _cosine_top_k(query_emb, corpus_embs, texts: list[str], k: int = 5) -> list[tuple[str, float]]:
    import numpy as np
    q = query_emb / (np.linalg.norm(query_emb) + 1e-9)
    c = corpus_embs / (np.linalg.norm(corpus_embs, axis=1, keepdims=True) + 1e-9)
    sims = c @ q
    top_idx = sims.argsort()[::-1][:k]
    return [(texts[i], float(sims[i])) for i in top_idx if sims[i] > 0.1]


def _split_sentences(text: str) -> list[str]:
    try:
        import pysbd
        seg = pysbd.Segmenter(language="en", clean=True)
        return [s.strip() for s in seg.segment(text) if len(s.strip()) > 20]
    except Exception:
        return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if len(s.strip()) > 20]


async def _fetch_oa_pdf(oa_url: str) -> str | None:
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=settings.oa_pdf_timeout_seconds) as client:
            # httpx timeouts are per read; a server that trickles bytes would stall the whole job, so cap the total.
            resp = await asyncio.wait_for(client.get(oa_url, follow_redirects=True), settings.oa_pdf_timeout_seconds)
            if resp.status_code != 200:
                return None
            if len(resp.content) > settings.max_oa_pdf_bytes:
                return None
            # Extract text from PDF bytes
            import fitz
            doc = fitz.open(stream=resp.content, filetype="pdf")
            pages = [page.get_text("text") for page in doc]
            doc.close()
            return "\n".join(pages)
    except Exception as e:
        log.debug("evidence.pdf_fetch_failed", url=oa_url[:60], error=str(e))
        return None


async def _get_oa_pdf_url(doi: str | None, match_url: str | None) -> str | None:
    if not doi:
        return None
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.get(
                f"https://api.unpaywall.org/v2/{doi}",
                params={"email": settings.unpaywall_email},
            )
            if r.status_code == 200:
                data = r.json()
                # Only real PDF links: a landing page ("url") is HTML, which _fetch_oa_pdf can't read.
                for loc in [data.get("best_oa_location") or {}] + (data.get("oa_locations") or []):
                    if loc.get("url_for_pdf"):
                        return str(loc["url_for_pdf"])
            elif r.status_code == 422:
                log.warning("evidence.unpaywall_rejected_email")  # UNPAYWALL_EMAIL must be a real address
    except Exception:
        pass
    return None


async def retrieve_evidence(
    claim: str,
    doi: str | None,
    abstract: str | None,
    oa_pdf_url: str | None,
) -> tuple[list[tuple[str, float]], EvidenceBasis]:
    """
    Returns (chunks_with_scores, basis).
    chunks_with_scores: list of (sentence, similarity_score), best first.
    """
    full_text: str | None = None
    basis = EvidenceBasis.METADATA_ONLY

    # Try OpenAlex's PDF, then Unpaywall's (Unpaywall was only asked when OpenAlex had no link at all).
    if oa_pdf_url:
        full_text = await _fetch_oa_pdf(oa_pdf_url)
    if not full_text and doi and (up := await _get_oa_pdf_url(doi, None)) and up != oa_pdf_url:
        full_text = await _fetch_oa_pdf(up)
    if full_text:
        basis = EvidenceBasis.FULL_TEXT

    # Fall back to abstract
    if not full_text and abstract:
        full_text = abstract
        basis = EvidenceBasis.ABSTRACT_ONLY

    if not full_text:
        return [], EvidenceBasis.METADATA_ONLY

    sentences = _split_sentences(full_text)
    max_chunks = _FULLTEXT_MAX_CHUNKS if basis == EvidenceBasis.FULL_TEXT else _ABSTRACT_MAX_CHUNKS
    sentences = sentences[:max_chunks]

    if not sentences:
        return [], basis

    # An abstract is short enough to judge whole; full text is cut to the best few sentences.
    k = _FULLTEXT_TOP_K if basis == EvidenceBasis.FULL_TEXT else len(sentences)

    if not get_settings().local_models:
        from rapidfuzz.fuzz import token_set_ratio
        ranked = sorted(((s, token_set_ratio(claim, s) / 100.0) for s in sentences), key=lambda x: x[1], reverse=True)
        return ranked[:k], basis

    try:
        embedder = _get_embedder()
        q_emb = embedder.encode([claim], normalize_embeddings=True, show_progress_bar=False)[0]
        s_emb = embedder.encode(sentences, normalize_embeddings=True, show_progress_bar=False, batch_size=64)
        return _cosine_top_k(q_emb, s_emb, sentences, k=k), basis
    except Exception as e:
        log.error("evidence.embed_error", error=str(e))
        return [], basis
