"""Verity must fail safely: an outage, a deleted essay or a missing quote never turns into a false statement."""
import asyncio
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.api import routes_jobs
from app.config import get_settings
from app.llm import client
from app.models.schemas import ClaimSpan, ParsedReference, SourceMatch, SupportResult
from app.models.verdicts import Confidence, EvidenceBasis, SourceVerdict, SupportVerdict
from app.pipeline import evidence, orchestrator, support
from app.pipeline.link_claims import link_claims
from app.pipeline.parse_refs import _classify_type, parse_references, split_references
from app.pipeline.resolve import crossref, openalex, semantic_scholar
from app.pipeline.resolve.matcher import apply_doi_verdict
from app.pipeline.resolve.resolve import IndexesUnavailable, resolve
from app.store import db, ttl


@pytest.fixture
async def database(tmp_path):
    await db.init_db(f"sqlite+aiosqlite:///{tmp_path / 't.db'}")
    yield db
    await (await db.get_db()).close()


def _serve(monkeypatch, handler):
    init = httpx.AsyncClient.__init__
    monkeypatch.setattr(httpx.AsyncClient, "__init__",
                        lambda self, **kw: init(self, **{**kw, "transport": httpx.MockTransport(handler)}))
    real_sleep = asyncio.sleep
    monkeypatch.setattr(asyncio, "sleep", lambda _s: real_sleep(0))


def _ref(**kw):
    return ParsedReference(**{"ref_id": "R1", "raw": "x", "ref_type": "journal", "title": "Homework and achievement",
                              "authors": ["Cooper, H."], "year": 2006, **kw})


async def _verdict(ref):
    try:
        return (await resolve(ref))[1]
    except IndexesUnavailable:  # the orchestrator reports this as COULD_NOT_CHECK
        return SourceVerdict.COULD_NOT_CHECK


EMPTY = {"message": {"items": []}, "results": [], "data": []}


@pytest.mark.parametrize(("down", "verdict"), [
    (set(), SourceVerdict.NOT_FOUND),
    ({"api.semanticscholar.org"}, SourceVerdict.NOT_FOUND),
    ({"api.crossref.org"}, SourceVerdict.COULD_NOT_CHECK),
    ({"api.openalex.org", "api.semanticscholar.org"}, SourceVerdict.COULD_NOT_CHECK),
])
@pytest.mark.parametrize("status", [429, 503])
async def test_outage_is_not_not_found(database, monkeypatch, down, verdict, status):
    _serve(monkeypatch, lambda r: httpx.Response(status if r.url.host in down else 200, json=EMPTY))
    assert await _verdict(_ref()) == verdict


async def test_unrelated_hits_do_not_hide_a_crossref_outage(database, monkeypatch):
    junk = {"results": [{"id": "W1", "title": "Soil bacteria in alpine lakes", "publication_year": 1990}], "data": []}
    _serve(monkeypatch, lambda r: httpx.Response(503) if r.url.host == "api.crossref.org" else httpx.Response(200, json=junk))
    assert await _verdict(_ref()) == SourceVerdict.COULD_NOT_CHECK


async def test_outage_reaches_the_report(database, monkeypatch):
    async def parse(*_, **__):
        return [_ref()]

    monkeypatch.setattr(orchestrator, "parse_references", parse)
    _serve(monkeypatch, lambda _r: httpx.Response(503))
    job = _job()
    await db.upsert_job(job["job_id"], job)
    done = await orchestrator.run_pipeline(job["job_id"], raw_text="A claim (Cooper, 2006).\n\nReferences\n\nCooper")
    assert done.results[0].source_verdict == SourceVerdict.COULD_NOT_CHECK
    assert done.summary.could_not_check == 1 and "Crossref" in done.degraded_sources


async def test_llm_outage_is_not_not_found(database, monkeypatch):
    async def down(*_):
        raise RuntimeError("429")

    monkeypatch.setattr(client, "generate_json", down)
    _serve(monkeypatch, lambda _r: httpx.Response(200, json=EMPTY))
    refs = await parse_references("Hviid, A. (2019). Measles and autism. Annals of Internal Medicine, 170(8), 513-520.")
    assert await _verdict(refs[0]) == SourceVerdict.COULD_NOT_CHECK


def _job(hours=1):
    now = datetime.now(UTC)
    job = routes_jobs._new_job("teacher").model_dump()
    return {**job, "expires_at": (now + timedelta(hours=hours)).isoformat()}


MATCH = SourceMatch(source="crossref", id="d", doi="10.1/w", title="Ileal hyperplasia in children", authors=["Wakefield, A."],
                    year=1998, venue="The Lancet", url="", score=0)


@pytest.mark.parametrize(("title", "year", "verdict"), [
    (MATCH.title, 1998, SourceVerdict.RETRACTED),
    (MATCH.title, 2001, SourceVerdict.RETRACTED),
    ("Reading speed among adults", 1998, SourceVerdict.METADATA_MISMATCH),  # wrong DOI: another paper's retraction
])
async def test_wrong_details_do_not_hide_a_retraction(database, monkeypatch, title, year, verdict):
    ref = _ref(title=title, authors=["Wakefield, A."], year=year, doi="10.1/w")

    async def parse(*_, **__):
        return [ref]

    async def found(r):
        return *apply_doi_verdict(r, MATCH.model_copy(deep=True)), None, None

    async def notice(*_):
        return {"type": "retraction", "notice_doi": "n", "date": 2010, "source": "crossref"}

    async def judge(claim, *_, **__):
        return SupportResult(claim_id=claim.claim_id, verdict=SupportVerdict.SUPPORTED, confidence=Confidence.LOW, explanation="")

    for name, fn in (("parse_references", parse), ("resolve", found), ("check_retraction", notice), ("judge_support", judge)):
        monkeypatch.setattr(orchestrator, name, fn)
    job = _job()
    await db.upsert_job(job["job_id"], job)
    done = await orchestrator.run_pipeline(job["job_id"], raw_text=f"A claim (Wakefield, {year}).\n\nReferences\n\nWakefield")
    result = done.results[0]
    assert result.source_verdict == verdict
    if year == 2001:
        assert "year" in result.match.field_diffs  # the wrong year is still reported


async def test_expired_jobs_are_refused_and_deleted(database, monkeypatch):
    old, live = _job(-1), _job()
    for job in (old, live):
        await db.upsert_job(job["job_id"], job)
    assert await db.get_job(old["job_id"]) is None

    task = asyncio.create_task(ttl.cleanup_loop())
    await asyncio.sleep(0.2)
    task.cancel()
    async with (await db.get_db()).execute("SELECT job_id FROM jobs") as cur:
        assert [r["job_id"] for r in await cur.fetchall()] == [live["job_id"]]


async def test_deleted_job_is_not_brought_back(database):
    job = _job()
    await db.update_job(job["job_id"], job)
    assert await db.get_job(job["job_id"]) is None


@pytest.mark.parametrize("verdict", ["SUPPORTED", "PARTIAL", "CONTRADICTED", "nonsense"])
async def test_no_quote_no_finding(monkeypatch, verdict):
    async def chunks(**_):
        return [("Twelve children were studied.", 0.9)], EvidenceBasis.ABSTRACT_ONLY

    async def llm(*_):
        return {"verdict": verdict, "quote": "", "explanation": "x"}

    monkeypatch.setattr(get_settings(), "local_models", False)
    monkeypatch.setattr(get_settings(), "gemini_api_key", "test")
    monkeypatch.setattr(evidence, "retrieve_evidence", chunks)
    monkeypatch.setattr(client, "generate_json", llm)
    claim = ClaimSpan(claim_id="c", text="MMR causes autism.", start=0, end=1, ref_ids=["R1"])
    assert (await support.judge_support(claim, MATCH)).verdict == SupportVerdict.NEEDS_REVIEW


@pytest.mark.parametrize(("written", "found", "same"), [
    ("N Engl J Med", "New England Journal of Medicine", True),
    ("J. Educ. Psychol.", "Journal of Educational Psychology", True),
    ("Proc. Natl. Acad. Sci. U.S.A.", "Proceedings of the National Academy of Sciences", True),
    ("PNAS", "Proceedings of the National Academy of Sciences", True),
    ("JAMA", "Journal of the American Medical Association", True),
    ("J. Educ. Psychol.", "Journal of Clinical Oncology", False),
    ("Fake Journal of Science", "Journal of Educational Psychology", False),
])
def test_journal_abbreviations(written, found, same):
    match = MATCH.model_copy(update={"venue": found, "field_diffs": {}})
    ref = _ref(title=MATCH.title, authors=["Wakefield, A.", "et al."], year=1998, venue=written, doi="10.1/w")
    assert (apply_doi_verdict(ref, match)[1] == SourceVerdict.VERIFIED) is same


def test_2020a_and_2020b_are_different_papers():
    refs = [_ref(ref_id=i, raw=f"Smith, J. (2020{s}). T.", authors=["Smith, J."], year=2020) for i, s in (("R1", "a"), ("R2", "b"))]
    claims, uncited = link_claims("Cats sleep (Smith, 2020a). Dogs bark, said Smith (2020b).", refs)
    assert [c.ref_ids for c in claims] == [["R1"], ["R2"]] and not uncited


def test_wrapped_line_starting_with_a_number_does_not_split_a_reference():
    apa = "References\n\nSmith, J. (2020). A title. Journal of Stuff,\n45 (3), 123-145.\n\nLee, K. (2019). Another title. Journal B, 2, 3-9."
    assert len(split_references(apa)) == 2
    ieee = "References\n[1] J. Smith, A title, Journal of Stuff,\n45 (3), 123-145.\n[2] K. Lee, Another title, Journal B."
    assert [e[:8] for e in split_references(ieee)] == ["J. Smith", "K. Lee, "]


def test_synthesis_is_not_a_thesis():
    assert _classify_type("Cooper, H. (2006). A synthesis of research. Review of Educational Research, 76.") == "journal"
    assert _classify_type("Cooper, H. (2006). Homework. Doctoral dissertation.") == "thesis"


async def test_clients_report_nothing_for_a_malformed_doi(database, monkeypatch):
    from app.pipeline.resolve import outage
    _serve(monkeypatch, lambda _r: httpx.Response(400))
    with outage.track() as failed:
        await crossref.lookup_doi("10.1/bad")
        await openalex.lookup_doi("10.1/bad")
        await semantic_scholar.lookup_doi("10.1/bad")
    assert not failed


async def test_a_hanging_model_falls_through_to_the_next(monkeypatch):
    """Gemini under load can hold a request open for minutes; each model gets a time limit, then the next is tried."""
    monkeypatch.setattr(get_settings(), "gemini_model", "slow,fast")
    monkeypatch.setattr(get_settings(), "llm_timeout_seconds", 0.05)

    async def generate(model, prompt):
        if model == "slow":
            await asyncio.sleep(10)
        return {"ok": model}

    async def miss(*_):
        return None

    async def store(*_):
        return None

    monkeypatch.setattr(client, "_generate", generate)
    monkeypatch.setattr("app.store.cache.cache_get", miss)
    monkeypatch.setattr("app.store.cache.cache_set", store)
    assert await client.generate_json("s", "u") == {"ok": "fast"}


@pytest.mark.parametrize("key", ["", "sk-test-openalex"])
async def test_openalex_key_goes_in_a_header_never_the_url(database, monkeypatch, key):
    """Search, DOI lookup and the retraction fallback all send the key as a Bearer header, and only when set."""
    from app.pipeline import retraction

    monkeypatch.setattr(get_settings(), "openalex_api_key", key)
    seen: list[httpx.Request] = []

    def handler(request):
        seen.append(request)
        return httpx.Response(200, json=EMPTY)

    _serve(monkeypatch, handler)
    await openalex.search(_ref())
    await openalex.lookup_doi("10.1/x")
    await retraction.check_retraction(_ref(doi="10.1/x"), MATCH)
    calls = [r for r in seen if r.url.host == "api.openalex.org"]
    assert len(calls) == 3
    for r in calls:
        assert r.headers.get("authorization") == (f"Bearer {key}" if key else None)
        assert not key or key not in str(r.url)


@pytest.mark.parametrize(("notice_type", "verdict", "judged"), [
    ("expression-of-concern", SourceVerdict.VERIFIED, True),
    ("partial-retraction", SourceVerdict.VERIFIED, True),
    ("removal", SourceVerdict.RETRACTED, False),
])
async def test_only_a_full_retraction_is_stamped_retracted(database, monkeypatch, notice_type, verdict, judged):
    ref = _ref(title=MATCH.title, authors=["Wakefield, A."], year=1998, doi="10.1/w")

    async def parse(*_, **__):
        return [ref]

    async def found(r):
        return *apply_doi_verdict(r, MATCH.model_copy(deep=True)), None, None

    async def notice(*_):
        return {"type": notice_type, "notice_doi": "n", "date": 2010, "source": "crossref"}

    async def judge(claim, *_, **__):
        return SupportResult(claim_id=claim.claim_id, verdict=SupportVerdict.SUPPORTED, confidence=Confidence.LOW, explanation="")

    for name, fn in (("parse_references", parse), ("resolve", found), ("check_retraction", notice), ("judge_support", judge)):
        monkeypatch.setattr(orchestrator, name, fn)
    job = _job()
    await db.upsert_job(job["job_id"], job)
    done = await orchestrator.run_pipeline(job["job_id"], raw_text="A claim (Wakefield, 1998).\n\nReferences\n\nWakefield")
    result = done.results[0]
    assert result.source_verdict == verdict and result.retraction["type"] == notice_type
    assert (result.support[0].verdict == SupportVerdict.SUPPORTED) == judged


async def test_report_lists_uncited_and_unlisted_citations(database, monkeypatch):
    refs = [_ref(title=MATCH.title, authors=["Wakefield, A."], year=1998, doi="10.1/w"),
            _ref(title="Reading speed among adults", authors=["Okafor, L."], year=2001)]
    refs[1].ref_id = "R2"

    async def parse(*_, **__):
        return refs

    async def found(r):
        return None, SourceVerdict.NOT_FOUND, None, None, None

    monkeypatch.setattr(orchestrator, "parse_references", parse)
    monkeypatch.setattr(orchestrator, "resolve", found)
    job = _job()
    await db.upsert_job(job["job_id"], job)
    done = await orchestrator.run_pipeline(job["job_id"], raw_text="A claim (Wakefield, 1998). Another (Smith, 2020).\n\nReferences\n\nWakefield")
    assert done.uncited == ["R2"] and done.unlisted == ["(Smith, 2020)"] and done.summary.uncited == 1


async def test_a_wrong_doi_note_survives_a_failed_title_search(database, monkeypatch):
    """The DOI resolves to another paper, then Crossref's title search fails: still COULD_NOT_CHECK, with the note."""
    other = {"message": {"DOI": "10.1/other", "title": ["Soil bacteria in alpine lakes"], "author": [{"family": "Berg"}],
                         "published": {"date-parts": [[1990]]}, "type": "journal-article"}}

    def handler(r):
        if r.url.host == "api.crossref.org":
            return httpx.Response(200, json=other) if "/works/10.1" in r.url.path else httpx.Response(503)
        return httpx.Response(200, json=EMPTY)

    _serve(monkeypatch, handler)
    with pytest.raises(IndexesUnavailable) as e:
        await resolve(_ref(doi="10.1/other"))
    assert e.value.note and e.value.note.startswith("This DOI belongs to a different paper: 'Soil bacteria in alpine lakes'")

    async def parse(*_, **__):
        return [_ref(doi="10.1/other")]

    monkeypatch.setattr(orchestrator, "parse_references", parse)
    job = _job()
    await db.upsert_job(job["job_id"], job)
    done = await orchestrator.run_pipeline(job["job_id"], raw_text="A claim (Cooper, 2006).\n\nReferences\n\nCooper")
    assert done.results[0].source_verdict == SourceVerdict.COULD_NOT_CHECK
    assert done.results[0].note == e.value.note


async def test_crossref_title_search_waits_longer_and_retries_once(database, monkeypatch):
    from app.pipeline.resolve import crossref

    calls: list[httpx.Request] = []
    always_slow = False

    def handler(r):
        calls.append(r)
        if always_slow or len(calls) == 1:
            raise httpx.ReadTimeout("slow", request=r)
        return httpx.Response(200, json={"message": {"items": [{"DOI": "10.1/x", "title": ["Homework and achievement"]}]}})

    _serve(monkeypatch, handler)
    assert [m.title for m in await crossref.search(_ref())] == ["Homework and achievement"]
    assert len(calls) == 2 and [c.extensions["timeout"]["read"] for c in calls] == [20.0, 20.0]

    calls.clear()
    always_slow = True
    with pytest.raises(httpx.ReadTimeout):
        await crossref.search(_ref(title="Another title entirely"))
    assert len(calls) == 2  # one retry, not three attempts


async def test_each_source_is_judged_on_its_own_part_of_a_shared_sentence(database, monkeypatch):
    hviid = _ref(title="Measles, mumps, rubella vaccination and autism", authors=["Hviid, A."], year=2019)
    cooper = _ref(title="Does homework improve academic achievement?", authors=["Cooper, H."], year=2006)
    cooper.ref_id = "R2"
    seen: dict[str, str | None] = {}

    async def parse(*_, **__):
        return [hviid, cooper]

    async def found(r):
        return SourceMatch(source="crossref", id=r.ref_id, title=r.title, authors=r.authors, year=r.year, url="", score=1), \
            SourceVerdict.VERIFIED, None, "abstract", None

    async def judge(claim, match, *_, part=None, **__):
        seen[match.id] = part
        return SupportResult(claim_id=claim.claim_id, verdict=SupportVerdict.SUPPORTED, confidence=Confidence.LOW, explanation="")

    async def no_notice(*_):
        return None

    for name, fn in (("parse_references", parse), ("resolve", found), ("judge_support", judge), ("check_retraction", no_notice)):
        monkeypatch.setattr(orchestrator, name, fn)
    job = _job()
    await db.upsert_job(job["job_id"], job)
    await orchestrator.run_pipeline(job["job_id"], raw_text=(
        "MMR vaccination was not associated with autism in a Danish cohort (Hviid et al., 2019), but homework had a "
        "positive influence on achievement in US studies (Cooper et al., 2006).\n\nReferences\n\nHviid\n\nCooper"))
    assert seen == {"R1": "MMR vaccination was not associated with autism in a Danish cohort",
                    "R2": "homework had a positive influence on achievement in US studies"}
