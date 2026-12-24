"""Retraction and expression-of-concern check (§7.6)."""
from __future__ import annotations

import structlog

from ..models.schemas import ParsedReference, SourceMatch
from .resolve import crossref, openalex

log = structlog.get_logger()


async def check_retraction(ref: ParsedReference, match: SourceMatch | None) -> dict | None:
    """
    Returns retraction info dict or None.
    Format: {type, notice_doi, date, source, url}
    """
    if match is None:
        return None

    doi = match.doi or ref.doi
    if not doi:
        return None

    # Crossref is authoritative (carries Retraction Watch data)
    try:
        info = await crossref.get_retraction_info(doi)
        if info:
            if info.get("notice_doi"):
                info["url"] = f"https://doi.org/{info['notice_doi']}"
            log.info("retraction.found", doi=doi, type=info.get("type"), source="crossref")
            return info
    except Exception as e:
        log.warning("retraction.crossref_error", doi=doi, error=str(e))

    # Fallback: check OpenAlex via raw API (is_retracted field)
    try:
        import httpx

        from ..config import get_settings
        settings = get_settings()
        async with httpx.AsyncClient(
            timeout=settings.http_timeout_seconds, headers=openalex._make_headers(settings.openalex_mailto),
        ) as client:
            r = await client.get(
                "https://api.openalex.org/works",
                params={"filter": f"doi:{doi}", "select": "is_retracted", "mailto": settings.openalex_mailto},
            )
            if r.status_code == 200:
                results = r.json().get("results", [])
                if results and results[0].get("is_retracted"):
                    return {"type": "retraction", "notice_doi": None, "date": None, "source": "openalex", "url": None}
    except Exception as e:
        log.warning("retraction.openalex_error", doi=doi, error=str(e))

    return None
