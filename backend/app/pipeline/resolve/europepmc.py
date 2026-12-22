"""Europe PMC: free abstracts for biomedical papers, used when OpenAlex has none."""
from __future__ import annotations

import re

import httpx
import structlog

from ...config import get_settings
from ...store.cache import cache_get, cache_set

log = structlog.get_logger()

_HOST = "www.ebi.ac.uk"
_URL = f"https://{_HOST}/europepmc/webservices/rest/search"


async def get_abstract(doi: str) -> str | None:
    settings = get_settings()
    params = {"query": f'DOI:"{doi}"', "resultType": "core", "format": "json", "pageSize": "1"}
    data = await cache_get(_HOST, "/search", params)
    if data is None:
        try:
            async with httpx.AsyncClient(timeout=settings.http_timeout_seconds) as client:
                resp = await client.get(_URL, params=params)
            resp.raise_for_status()
            data = resp.json()
        except Exception as e:
            log.warning("europepmc.error", doi=doi, error=str(e))
            return None
        await cache_set(_HOST, "/search", params, data, settings.cache_ttl_days)
    results = (data.get("resultList") or {}).get("result") or []
    text = results[0].get("abstractText") if results else None
    if not text:
        return None
    # Section headings arrive as <h4>Conclusions</h4>; keep them as sentence breaks.
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", ". ", text))
    return re.sub(r"\.(\s*\.)+", ".", text).strip(" .") or None
