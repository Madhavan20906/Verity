"""OpenAlex API client."""
from __future__ import annotations

import asyncio

import httpx
import structlog
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from ...config import get_settings
from ...models.schemas import ParsedReference, SourceMatch
from ...store.cache import cache_get, cache_set
from ...util.text import rebuild_abstract
from .outage import report

log = structlog.get_logger()

_HOST = "api.openalex.org"
_BASE = f"https://{_HOST}"
_SEM = asyncio.Semaphore(5)
_FIELDS = "id,doi,title,authorships,publication_year,primary_location,is_retracted,best_oa_location,abstract_inverted_index"


def _make_headers(mailto: str) -> dict:
    headers = {"User-Agent": f"Verity/0.1 (citation-checker; mailto:{mailto})"}
    if key := get_settings().openalex_api_key:
        headers["Authorization"] = f"Bearer {key}"  # a header, so the key stays out of URLs, cache keys and logs
    return headers


def _parse_work(w: dict) -> SourceMatch:
    # OpenAlex sends explicit nulls (source, author, title), so `.get(k, {})` is not enough.
    authors = [n for a in w.get("authorships") or [] if (n := (a.get("author") or {}).get("display_name"))]
    doi = (w.get("doi") or "").replace("https://doi.org/", "").strip() or None
    venue = ((w.get("primary_location") or {}).get("source") or {}).get("display_name") or ""
    year = w.get("publication_year")

    return SourceMatch(
        source="openalex",
        id=w.get("id", ""),
        doi=doi,
        title=w.get("title") or "",
        authors=authors,
        year=year,
        venue=venue,
        url=f"https://doi.org/{doi}" if doi else w.get("id", ""),
        score=0.0,
        field_diffs={},
    )


def _get_abstract(w: dict) -> str:
    idx = w.get("abstract_inverted_index")
    if idx:
        return rebuild_abstract(idx)
    return ""


def _get_oa_pdf(w: dict) -> str | None:
    loc = w.get("best_oa_location") or {}
    return loc.get("pdf_url") or loc.get("url_for_pdf")


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=1, max=8),
    retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError)),
    reraise=True,
)
async def _get(client: httpx.AsyncClient, url: str, params: dict) -> dict | None:
    async with _SEM:
        resp = await client.get(url, params=params)
    if resp.status_code in (429, 503):
        log.warning("openalex.throttled", status=resp.status_code)
        report("OpenAlex")
        await asyncio.sleep(2)
        return None
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    return resp.json()


async def lookup_doi(doi: str) -> tuple[SourceMatch | None, str | None, str | None]:
    """Returns (match, abstract, oa_pdf_url)."""
    settings = get_settings()
    params = {"filter": f"doi:{doi}", "select": _FIELDS, "mailto": settings.openalex_mailto}
    cached = await cache_get(_HOST, "/works", params)

    if cached is None:
        async with httpx.AsyncClient(
            timeout=settings.http_timeout_seconds,
            headers=_make_headers(settings.openalex_mailto),
        ) as client:
            try:
                cached = await _get(client, f"{_BASE}/works", params)
            except Exception as e:
                log.warning("openalex.doi_lookup.error", doi=doi, error=str(e))
                report("OpenAlex", e)
                return None, None, None
        if cached:
            await cache_set(_HOST, "/works", params, cached, settings.cache_ttl_days)

    if not cached:
        return None, None, None

    results = cached.get("results", [])
    if not results:
        return None, None, None

    w = results[0]
    # Return abstract text instead of is_retracted; retraction checked separately
    return _parse_work(w), _get_abstract(w), _get_oa_pdf(w)


async def search(ref: ParsedReference, per_page: int = 5) -> list[SourceMatch]:
    settings = get_settings()
    if not ref.title:
        return []

    query = ref.title
    params = {"search": query, "select": _FIELDS, "per-page": str(per_page), "mailto": settings.openalex_mailto}
    cached = await cache_get(_HOST, "/works_search", params)

    if cached is None:
        async with httpx.AsyncClient(
            timeout=settings.http_timeout_seconds,
            headers=_make_headers(settings.openalex_mailto),
        ) as client:
            try:
                cached = await _get(client, f"{_BASE}/works", params)
            except Exception as e:
                log.warning("openalex.search.error", title=ref.title, error=str(e))
                raise
        if not cached:
            raise RuntimeError("openalex search throttled or unavailable")
        await cache_set(_HOST, "/works_search", params, cached, settings.cache_ttl_days)

    return [_parse_work(w) for w in cached.get("results", [])]


async def get_abstract_for_doi(doi: str) -> str:
    _, abstract, _ = await lookup_doi(doi)
    return abstract or ""
