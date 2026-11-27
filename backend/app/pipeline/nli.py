"""
NLI scoring via cross-encoder/nli-deberta-v3-base (§7.7).
Lazy-loaded on first use. Scores (premise, hypothesis) pairs in a batch.
"""
from __future__ import annotations

from functools import lru_cache

import structlog

log = structlog.get_logger()

# DeBERTa-v3 label order: contradiction=0, neutral=1, entailment=2
_LABEL_MAP = {0: "contradiction", 1: "neutral", 2: "entailment"}


@lru_cache(maxsize=1)
def _get_nli_pipeline():
    from transformers import pipeline

    from ..config import get_settings
    settings = get_settings()
    log.info("nli.loading_model", model=settings.nli_model)
    p = pipeline(
        "text-classification",
        model=settings.nli_model,
        return_all_scores=True,
        device=-1,  # CPU
    )
    log.info("nli.model_loaded")
    return p


def score_pairs(pairs: list[tuple[str, str]]) -> list[dict[str, float]]:
    """
    Score a list of (premise, hypothesis) pairs.
    Returns list of {"entailment": float, "contradiction": float, "neutral": float}.
    NLI input format: premise + " [SEP] " + hypothesis (DeBERTa accepts this directly).
    """
    if not pairs:
        return []
    try:
        pipe = _get_nli_pipeline()
        # DeBERTa-v3-base expects [CLS] premise [SEP] hypothesis format
        inputs = [f"{premise} [SEP] {hypothesis}" for premise, hypothesis in pairs]
        raw = pipe(inputs, truncation=True, max_length=512)
        results: list[dict[str, float]] = []
        for item in raw:
            d: dict[str, float] = {"entailment": 0.0, "contradiction": 0.0, "neutral": 0.0}
            for entry in item:
                label = entry["label"].lower()
                score = float(entry["score"])
                if label in d:
                    d[label] = score
                elif "entail" in label:
                    d["entailment"] = score
                elif "contra" in label:
                    d["contradiction"] = score
                else:
                    d["neutral"] = score
            results.append(d)
        return results
    except Exception as e:
        log.error("nli.score_error", error=str(e))
        return [{"entailment": 0.0, "contradiction": 0.0, "neutral": 1.0}] * len(pairs)


async def score_pairs_async(pairs: list[tuple[str, str]]) -> list[dict[str, float]]:
    """Async wrapper — runs NLI in a thread pool to not block the event loop."""
    import asyncio
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, score_pairs, pairs)
