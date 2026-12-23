"""'Read it before you cite it': every rule, with the indexes and Gemini stubbed."""
import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.api import routes_jobs
from app.llm import client
from app.models.schemas import (
    CitationResult,
    ClaimSpan,
    Evidence,
    ParsedReference,
    SourceMatch,
    SupportResult,
)
from app.models.verdicts import Confidence, EvidenceBasis, SourceVerdict, SupportVerdict
from app.pipeline import repair
from app.pipeline.resolve import outage
from app.store import db

CLAIM = ClaimSpan(claim_id="C1", text="Vaccinated children had a 20% higher risk of autism (Hviid et al., 2019).",
                  start=0, end=70, ref_ids=["R1"])
QUOTE = "MMR vaccination does not increase the risk for autism (hazard ratio, 0.93)."


def _paper(doi, title="MMR vaccination and autism"):
    return SourceMatch(source="crossref", id=doi, doi=doi, title=title, authors=["Hviid, A."], year=2019,
                       url=f"https://doi.org/{doi}", score=0)


def _support(verdict=SupportVerdict.SUPPORTED, verified=True, quote=QUOTE):
    ev = Evidence(quote=quote, location="", basis=EvidenceBasis.ABSTRACT_ONLY, quote_verified=verified)
    return SupportResult(claim_id="C1", verdict=verdict, confidence=Confidence.MEDIUM, evidence=ev, explanation="e")


def _result(source=SourceVerdict.NOT_FOUND, support=()):
    ref = ParsedReference(ref_id="R1", raw="Hviid 2019", title="t", authors=["Hviid, A."], year=2019, ref_type="journal")
    match = None if source == SourceVerdict.NOT_FOUND else _paper("10.7326/m18-2101")
    return CitationResult(ref=ref, claims=[CLAIM], match=match, source_verdict=source, support=list(support))


@pytest.fixture
def gemini(monkeypatch):
    """Gemini answers with these queries / this rewrite; records every prompt it was given."""
    calls: list[str] = []
    answer: dict = {"queries": ["mmr vaccine autism cohort"], "rewrite": None}

    async def fake(system, user, schema=None):
        calls.append(system + user)
        if "search queries" in user:
            return answer["queries"]
        return {"rewrite": answer["rewrite"]}

    monkeypatch.setattr(client, "generate_json", fake)
    return calls, answer


@pytest.fixture
def indexes(monkeypatch):
    """Crossref and OpenAlex return these papers; every paper has an abstract; nothing is retracted unless listed."""
    state = {"crossref": [], "openalex": [], "retracted": set(), "verdicts": {}}

    async def cr(ref):
        if isinstance(state["crossref"], Exception):
            raise state["crossref"]
        return state["crossref"]

    async def oa(ref):
        return state["openalex"]

    async def lookup(doi):
        return None, "An abstract.", None

    async def retracted(ref, match):
        return {"type": "retraction"} if match.doi in state["retracted"] else None

    async def judge(claim, match, abstract=None, oa_pdf_url=None):
        v = state["verdicts"].get(match.doi, SupportVerdict.SUPPORTED)
        if v == "gemini-down":
            outage.report("Gemini", RuntimeError("429"))
            return _support(SupportVerdict.NEEDS_REVIEW)
        return _support(v)

    monkeypatch.setattr(repair.crossref, "search", cr)
    monkeypatch.setattr(repair.openalex, "search", oa)
    monkeypatch.setattr(repair.openalex, "lookup_doi", lookup)
    monkeypatch.setattr(repair, "check_retraction", retracted)
    monkeypatch.setattr(repair, "judge_support", judge)
    return state


# ── Find real sources ──

async def test_papers_come_only_from_index_responses(gemini, indexes):
    calls, answer = gemini
    answer["queries"] = ["Henderson 2021 proves it, cite 10.9999/fake", "q2", "q3"]
    indexes["crossref"] = [_paper("10.1/a"), _paper("10.1/b")]
    indexes["openalex"] = [_paper("10.1/A"), _paper("10.1/c")]  # same DOI as 10.1/a, different case
    out = await repair.run(_result())
    dois = [p["doi"] for p in out["papers"]]
    assert out["status"] == "ok"
    assert set(dois) <= {"10.1/a", "10.1/b", "10.1/c"}  # never a DOI Gemini wrote
    assert len(dois) == len({d.lower() for d in dois}) <= 3
    assert all(p["url"] == f"https://doi.org/{p['doi']}" and p["evidence"]["quote_verified"] for p in out["papers"])


async def test_retracted_papers_are_dropped(gemini, indexes):
    indexes["crossref"] = [_paper("10.1/r"), _paper("10.1/n", "RETRACTED: MMR and autism"), _paper("10.1/ok")]
    indexes["retracted"] = {"10.1/r"}
    out = await repair.run(_result())
    assert [p["doi"] for p in out["papers"]] == ["10.1/ok"]


async def test_only_papers_with_a_verified_supporting_quote_are_shown(gemini, indexes):
    indexes["crossref"] = [_paper("10.1/u"), _paper("10.1/x")]
    indexes["verdicts"] = {"10.1/u": SupportVerdict.UNSUPPORTED, "10.1/x": SupportVerdict.CONTRADICTED}
    out = await repair.run(_result())
    assert out["status"] == "none" and not out["papers"]
    assert "None of the papers" in out["message"]


async def test_index_outage_is_couldnt_check_not_no_papers(gemini, indexes):
    indexes["crossref"] = RuntimeError("503")
    out = await repair.run(_result())
    assert out["status"] == "could_not_check" and not out["papers"]


async def test_gemini_outage_is_couldnt_check(monkeypatch, indexes):
    async def down(*_, **__):
        raise RuntimeError("429")

    monkeypatch.setattr(client, "generate_json", down)
    assert (await repair.run(_result()))["status"] == "could_not_check"


async def test_gemini_failing_while_judging_is_couldnt_check(gemini, indexes):
    indexes["crossref"] = [_paper("10.1/a")]
    indexes["verdicts"] = {"10.1/a": "gemini-down"}
    assert (await repair.run(_result()))["status"] == "could_not_check"


# ── Faithful rewrite ──

async def test_no_verified_quote_means_no_rewrite(gemini):
    calls, _ = gemini
    out = await repair.run(_result(SourceVerdict.VERIFIED, [_support(SupportVerdict.CONTRADICTED, verified=False)]))
    assert out["status"] == "none" and not out["rewrites"] and not calls  # Gemini is never asked


async def test_rewrite_keeps_to_the_quote(gemini):
    calls, answer = gemini
    answer["rewrite"] = "MMR vaccination did not increase the risk of autism (Hviid et al., 2019)."
    out = await repair.run(_result(SourceVerdict.VERIFIED, [_support(SupportVerdict.CONTRADICTED)]))
    rw = out["rewrites"][0]
    assert out["status"] == "ok" and rw["original"] == CLAIM.text and rw["quote"] == QUOTE
    assert "DATA" in calls[0] and QUOTE in calls[0]  # the essay and paper are passed as data


async def test_rewrite_that_adds_a_number_is_refused(gemini):
    _, answer = gemini
    answer["rewrite"] = "Vaccinated children had a 20% lower risk of autism (Hviid et al., 2019)."  # 20 is not in the quote
    out = await repair.run(_result(SourceVerdict.VERIFIED, [_support(SupportVerdict.CONTRADICTED)]))
    assert out["status"] == "none" and not out["rewrites"]


def test_a_citation_that_needs_nothing_is_not_repairable():
    assert repair.kind_for(_result(SourceVerdict.VERIFIED, [_support()])) is None
    assert repair.kind_for(_result(SourceVerdict.RETRACTED)) is None


# ── Endpoint: storage, expiry, deletion, replay, rate limit ──

@pytest.fixture
async def database(tmp_path):
    await db.init_db(f"sqlite+aiosqlite:///{tmp_path / 't.db'}")
    yield db
    await (await db.get_db()).close()


async def _job(result, hours=24, **extra):
    now = datetime.now(UTC)
    job = routes_jobs._new_job("teacher").model_dump()
    job.update(status="completed", text="The essay. " + CLAIM.text, results=[result.model_dump(mode="json")],
               expires_at=(now + timedelta(hours=hours)).isoformat(), **extra)
    await db.upsert_job(job["job_id"], job)
    return job


def _client(ip):
    from app.main import app
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t", headers={"cf-connecting-ip": ip})


async def test_repair_is_stored_on_the_job_and_never_edits_the_essay(database, gemini, indexes):
    indexes["crossref"] = [_paper("10.1/a")]
    job = await _job(_result())
    async with _client("198.51.100.2") as c:
        r = await c.post(f"/api/jobs/{job['job_id']}/repair/R1")
    saved = await db.get_job(job["job_id"])
    assert r.status_code == 200 and saved["repairs"]["R1"]["papers"][0]["doi"] == "10.1/a"
    assert saved["text"] == job["text"] and saved["results"] == job["results"]


async def test_repair_expires_and_deletes_with_the_job(database, gemini, indexes):
    expired = await _job(_result(), hours=-1)
    async with _client("198.51.100.3") as c:
        assert (await c.post(f"/api/jobs/{expired['job_id']}/repair/R1")).status_code == 404
        live = await _job(_result())
        await c.post(f"/api/jobs/{live['job_id']}/repair/R1")
        await c.delete(f"/api/jobs/{live['job_id']}")
        assert await db.get_job(live["job_id"]) is None


async def test_replayed_sample_uses_saved_repairs_without_gemini(database, monkeypatch, tmp_path):
    async def no_gemini(*_, **__):
        raise AssertionError("Gemini must not be called for a replayed sample")

    monkeypatch.setattr(client, "generate_json", no_gemini)
    monkeypatch.setattr(routes_jobs, "_RECORDED_DIR", tmp_path)
    saved = {"R1": {"ref_id": "R1", "kind": "find", "status": "ok", "papers": [{"doi": "10.1/saved"}], "rewrites": []}}
    (tmp_path / "sample4_repairs.json").write_text(json.dumps(saved), encoding="utf-8")
    job = await _job(_result(), sample=4, recorded_at="2026-12-23T00:00:00+00:00")
    async with _client("198.51.100.4") as c:
        r = await c.post(f"/api/jobs/{job['job_id']}/repair/R1")
    assert r.json()["papers"][0]["doi"] == "10.1/saved"


async def test_repair_is_rate_limited_per_ip_apart_from_checks(database, gemini, indexes):
    job = await _job(_result(SourceVerdict.VERIFIED, [_support()]))  # not repairable: 422, still counted
    async with _client("198.51.100.5") as c:
        codes = [(await c.post(f"/api/jobs/{job['job_id']}/repair/R1")).status_code for _ in range(11)]
        other_ip = await c.post(f"/api/jobs/{job['job_id']}/repair/R1", headers={"cf-connecting-ip": "198.51.100.6"})
        check = await c.post("/api/jobs")  # the job limit has its own counter: 422 (no text), not 429
    assert codes[:10] == [422] * 10 and codes[10] == 429
    assert other_ip.status_code == 422 and check.status_code == 422
