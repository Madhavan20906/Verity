"""Semantic Scholar API client."""
from __future__ import annotations

import asyncio

import httpx
import structlog
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from ...config import get_settings
from ...models.schemas import ParsedReference, SourceMatch
from ...store.cache import cache_get, cache_set
from .outage import report

log = structlog.get_logger()

_HOST = "api.semanticscholar.org"
_BASE = f"https://{_HOST}"
# shortcut: without key rate limit is ~1 req/s; Semaphore(1) keeps us safe
_SEM = asyncio.Semaphore(1)
_FIELDS = "externalIds,title,authors,year,venue,abstract,isOpenAccess,openAccessPdf"


def _make_headers(api_key: str = "") -> dict:
    h = {"User-Agent": "Verity/0.1 (citation-checker)"}
    if api_key:
        h["x-api-key"] = api_key
    return h


def _parse_paper(p: dict) -> SourceMatch:
    ext = p.get("externalIds", {}) or {}
    doi = ext.get("DOI") or None
    authors = [a["name"] for a in p.get("authors") or [] if a.get("name")]
    return SourceMatch(
        source="semantic_scholar",
        id=p.get("paperId", ""),
        doi=doi,
        title=p.get("title") or "",
        authors=authors,
        year=p.get("year"),
        venue=p.get("venue") or "",
        url=f"https://doi.org/{doi}" if doi else f"https://www.semanticscholar.org/paper/{p.get('paperId','')}",
        score=0.0,
        field_diffs={},
    )


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=2, min=1, max=10),
    retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError)),
    reraise=True,
)
async def _get(client: httpx.AsyncClient, url: str, params: dict) -> dict | None:
    async with _SEM:
        resp = await client.get(url, params=params)
        await asyncio.sleep(1.0)  # always wait 1s after S2 call (no key)
    if resp.status_code == 429:
        report("Semantic Scholar")
        await asyncio.sleep(5)
        return None
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    return resp.json()


async def _fetch_doi(doi: str) -> dict | None:
    settings = get_settings()
    path = f"/graph/v1/paper/DOI:{doi}"
    params = {"fields": _FIELDS}
    cached = await cache_get(_HOST, path, params)

    if cached is None:
        async with httpx.AsyncClient(
            timeout=settings.http_timeout_seconds,
            headers=_make_headers(settings.semantic_scholar_api_key),
        ) as client:
            try:
                cached = await _get(client, f"{_BASE}{path}", params)
            except Exception as e:
                log.warning("s2.doi_lookup.error", doi=doi, error=str(e))
                report("Semantic Scholar", e)
                return None
        if cached:
            await cache_set(_HOST, path, params, cached, settings.cache_ttl_days)
    return cached if cached and cached.get("paperId") else None


async def lookup_doi(doi: str) -> SourceMatch | None:
    paper = await _fetch_doi(doi)
    return _parse_paper(paper) if paper else None


async def get_abstract(doi: str) -> str | None:
    """Fallback abstract source when OpenAlex has none (or refuses a cloud host's requests)."""
    paper = await _fetch_doi(doi)
    return (paper or {}).get("abstract") or None


async def search(ref: ParsedReference, limit: int = 5) -> list[SourceMatch]:
    settings = get_settings()
    if not ref.title:
        return []

    query = ref.title
    params = {"query": query, "fields": _FIELDS, "limit": str(limit)}
    path = "/graph/v1/paper/search"
    cached = await cache_get(_HOST, path, params)

    if cached is None:
        async with httpx.AsyncClient(
            timeout=settings.http_timeout_seconds,
            headers=_make_headers(settings.semantic_scholar_api_key),
        ) as client:
            try:
                cached = await _get(client, f"{_BASE}{path}", params)
            except Exception as e:
                log.warning("s2.search.error", title=ref.title, error=str(e))
                raise
        if not cached:
            raise RuntimeError("semantic scholar search throttled or unavailable")
        await cache_set(_HOST, path, params, cached, settings.cache_ttl_days)
    return [_parse_paper(p) for p in cached.get("data", [])]
