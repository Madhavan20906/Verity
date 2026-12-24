"""Crossref API client (polite pool)."""
from __future__ import annotations

import asyncio
from typing import Literal

import httpx
import structlog
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from ...config import get_settings
from ...models.schemas import ParsedReference, SourceMatch
from ...store.cache import cache_get, cache_set
from ...util.text import strip_jats
from .outage import report

log = structlog.get_logger()

_HOST = "api.crossref.org"
_BASE = f"https://{_HOST}"
_SEM = asyncio.Semaphore(5)


def _make_headers(mailto: str) -> dict:
    return {
        "User-Agent": f"Verity/0.1 (citation-checker; mailto:{mailto})",
        "Accept": "application/json",
    }


def _parse_work(work: dict, source: Literal["crossref", "openalex", "semantic_scholar"] = "crossref") -> SourceMatch:
    authors = [
        f"{a.get('family', '')}, {a.get('given', '')[:1]}.".strip(", .")
        for a in work.get("author", [])
        if a.get("family")
    ]
    year = None
    pub = work.get("published") or work.get("published-print") or work.get("issued")
    if pub and pub.get("date-parts"):
        try:
            year = int(pub["date-parts"][0][0])
        except (IndexError, TypeError, ValueError):
            pass

    titles = work.get("title", [])
    title = titles[0] if titles else ""

    venues = work.get("container-title", [])
    venue = venues[0] if venues else ""  # the publisher is not a venue (SSRN preprints read "Elsevier BV")

    doi = work.get("DOI", "")
    strip_jats(work.get("abstract", "") or "")

    return SourceMatch(
        source=source,
        id=doi or work.get("URL", ""),
        doi=doi or None,
        title=title,
        authors=authors,
        year=year,
        venue=venue,
        url=f"https://doi.org/{doi}" if doi else work.get("URL", ""),
        score=0.0,
        field_diffs={},
    )


class RateLimited(Exception):
    """429 from Crossref: retry, and never cache it as 'DOI not found'."""


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=1, max=8),
    retry=retry_if_exception_type((httpx.TimeoutException, httpx.NetworkError, RateLimited)),
    reraise=True,
)
async def _get(client: httpx.AsyncClient, url: str, params: dict) -> dict | None:
    async with _SEM:
        resp = await client.get(url, params=params)
    if resp.status_code == 429:
        raise RateLimited()
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    return resp.json()


async def lookup_doi(doi: str) -> SourceMatch | None:
    settings = get_settings()
    cached = await cache_get(_HOST, f"/works/{doi}", {})
    if cached is not None:
        if "message" in cached:
            return _parse_work(cached["message"])
        return None

    async with httpx.AsyncClient(
        timeout=settings.http_timeout_seconds,
        headers=_make_headers(settings.crossref_mailto),
    ) as client:
        try:
            data = await _get(client, f"{_BASE}/works/{doi}", {})
        except Exception as e:
            log.warning("crossref.doi_lookup.error", doi=doi, error=str(e))
            report("Crossref", e)
            return None

    if data:
        await cache_set(_HOST, f"/works/{doi}", {}, data, settings.cache_ttl_days)
        return _parse_work(data["message"])

    await cache_set(_HOST, f"/works/{doi}", {}, {}, settings.cache_ttl_days)  # cache miss
    return None


# Crossref's bibliographic search is slow under load: a longer timeout and one retry, not the DOI path's three.
SEARCH_TIMEOUT_SECONDS = 20.0
_search_get = _get.retry_with(stop=stop_after_attempt(2))  # type: ignore[attr-defined]


async def search(ref: ParsedReference, rows: int = 5) -> list[SourceMatch]:
    settings = get_settings()
    if not ref.title:
        return []

    query = ref.title
    if ref.authors:
        query += " " + " ".join(ref.authors[:2])

    params = {"query.bibliographic": query, "rows": str(rows), "select": "DOI,title,author,published,container-title,type,publisher"}
    cached = await cache_get(_HOST, "/works", params)
    if cached is not None:
        items = cached.get("message", {}).get("items", [])
        return [_parse_work(w) for w in items]

    async with httpx.AsyncClient(
        timeout=SEARCH_TIMEOUT_SECONDS,
        headers=_make_headers(settings.crossref_mailto),
    ) as client:
        try:
            data = await _search_get(client, f"{_BASE}/works", params)
        except Exception as e:
            log.warning("crossref.search.error", title=ref.title, error=str(e))
            raise

    if not data:
        raise RuntimeError("crossref search returned no response")
    await cache_set(_HOST, "/works", params, data, settings.cache_ttl_days)
    return [_parse_work(w) for w in data.get("message", {}).get("items", [])]


async def get_retraction_info(doi: str) -> dict | None:
    """Return retraction/correction/EoC info if present in the Crossref record."""
    # Try cache first (already fetched in lookup_doi)
    cached = await cache_get(_HOST, f"/works/{doi}", {})
    work = cached.get("message") if cached else None

    if work is None:
        match = await lookup_doi(doi)
        if match is None:
            return None
        cached = await cache_get(_HOST, f"/works/{doi}", {})
        work = cached.get("message") if cached else None

    if not work:
        return None

    return retraction_from_work(work)


# Most serious first. Corrections are not flags. Only a full retraction, withdrawal or removal makes the
# verdict RETRACTED; a partial retraction or an expression of concern is shown as a notice and support is still judged.
_SERIOUS = ("retraction", "withdrawal", "removal", "partial-retraction", "expression-of-concern")
FULL_RETRACTION = {"retraction", "removal"}


def retraction_from_work(work: dict) -> dict | None:
    """Pick the most serious retraction-type notice from a Crossref work record."""
    # `updated-by` carries Retraction Watch data on the original article; `update-to` is the older form.
    def kind(n: dict) -> str:
        return (n.get("type") or "").lower().replace("_", "-")
    notices = [n for n in (work.get("updated-by") or []) + (work.get("update-to") or []) if kind(n) in _SERIOUS]
    if notices:
        n = min(notices, key=lambda n: _SERIOUS.index(kind(n)))
        return {
            "type": "retraction" if kind(n) == "withdrawal" else kind(n),
            "notice_doi": n.get("DOI"),
            "date": (n.get("updated", {}).get("date-parts") or [[None]])[0][0],
            "source": n.get("source") or "crossref",
        }
    retracted_by = (work.get("relation") or {}).get("is-retracted-by")
    if retracted_by:
        return {"type": "retraction", "notice_doi": retracted_by[0].get("id"), "date": None, "source": "crossref"}
    if work.get("is-retracted"):
        return {"type": "retraction", "notice_doi": None, "date": None, "source": "crossref"}
    return None
