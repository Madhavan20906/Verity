"""Outages are not 'not found', expired reports are gone, and checks are rate limited."""
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.models.schemas import ParsedReference
from app.pipeline.resolve import resolve as resolve_mod


def _ref():
    return ParsedReference(ref_id="R1", raw="x", title="A study that may not exist", authors=["Henderson, A."], year=2021, ref_type="journal")


async def _down(ref):
    raise RuntimeError("503")


async def _empty(ref):
    return []


@pytest.mark.parametrize("cr,oa,s2,unavailable", [
    (_down, _empty, _empty, True),   # Crossref down
    (_empty, _down, _down, True),    # two of three down
    (_empty, _empty, _down, False),  # S2 throttled alone: Crossref and OpenAlex both answered
])
async def test_outage_is_not_reported_as_not_found(monkeypatch, cr, oa, s2, unavailable):
    monkeypatch.setattr(resolve_mod.crossref, "search", cr)
    monkeypatch.setattr(resolve_mod.openalex, "search", oa)
    monkeypatch.setattr(resolve_mod.semantic_scholar, "search", s2)
    if unavailable:
        with pytest.raises(resolve_mod.IndexesUnavailable):
            await resolve_mod.resolve(_ref())
    else:
        _, verdict, *_ = await resolve_mod.resolve(_ref())
        assert verdict == "NOT_FOUND"


async def test_expired_job_is_not_served(tmp_path):
    from app.store.db import get_job, init_db, upsert_job
    await init_db(f"sqlite+aiosqlite:///{tmp_path / 't.db'}")
    now = datetime.now(UTC)
    base = {"status": "completed", "mode": "teacher", "created_at": now.isoformat(), "cached": False}
    await upsert_job("old", {**base, "job_id": "old", "expires_at": (now - timedelta(minutes=1)).isoformat()})
    await upsert_job("new", {**base, "job_id": "new", "expires_at": (now + timedelta(hours=24)).isoformat()})
    assert await get_job("old") is None
    assert await get_job("new") is not None


def test_check_submissions_are_rate_limited(monkeypatch):
    from app.api import routes_jobs
    from app.main import app

    async def noop(*_):
        return None

    monkeypatch.setattr(routes_jobs, "_run_pipeline", noop)
    with TestClient(app) as client:
        codes = [client.post("/api/jobs", data={"text": "hi"}, headers={"cf-connecting-ip": "203.0.113.9"}).status_code for _ in range(6)]
        other = client.post("/api/jobs", data={"text": "hi"}, headers={"cf-connecting-ip": "203.0.113.10"}).status_code
    assert codes[:5] == [200] * 5 and codes[5] == 429
    assert other == 200


async def _jama_by_doi(doi):
    from app.models.schemas import SourceMatch
    return SourceMatch(source="crossref", id="x", doi=doi, title="Autism occurrence by MMR vaccine status among US children",
                       authors=["Jain, Anjali"], year=2015, venue="JAMA", url="u", score=0, field_diffs={}), "abstract", None


def _fake_with_real_doi():
    return ParsedReference(ref_id="R2", raw="Quill, B., & Zed, Q. (2015). Homework and long-term memory in goldfish. JAMA.",
                           title="Homework and long-term memory in goldfish: A randomized trial", authors=["Quill, B.", "Zed, Q."],
                           year=2015, doi="10.1001/jama.2015.3077", ref_type="journal", parsed=True)


@pytest.mark.parametrize("search,expected", [(_empty, "NOT_FOUND"), (_down, None)])
async def test_a_real_doi_on_an_invented_paper_falls_back_to_title_search(monkeypatch, search, expected):
    monkeypatch.setattr(resolve_mod, "_doi_lookup_all", _jama_by_doi)
    for idx in (resolve_mod.crossref, resolve_mod.openalex, resolve_mod.semantic_scholar):
        monkeypatch.setattr(idx, "search", search)
    if expected is None:
        with pytest.raises(resolve_mod.IndexesUnavailable):
            await resolve_mod.resolve(_fake_with_real_doi())
        return
    match, verdict, note, *_ = await resolve_mod.resolve(_fake_with_real_doi())
    assert match is None and verdict == expected and "different paper" in note
