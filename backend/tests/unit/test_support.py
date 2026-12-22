import pytest

from app.config import get_settings
from app.llm import client
from app.models.schemas import ClaimSpan, SourceMatch
from app.models.verdicts import EvidenceBasis, SupportVerdict
from app.pipeline import evidence, nli, support

CLAIM = ClaimSpan(claim_id="c1", text="The study found no association.", start=0, end=10, ref_ids=["r1"])
MATCH = SourceMatch(source="crossref", id="x", doi="10.1/x", title="T", authors=["A"], year=2002, url="u", score=1.0)
BACKGROUND = "It has been suggested that vaccination is a cause of autism."


@pytest.fixture
def nli_contradicts(monkeypatch):
    monkeypatch.setattr(get_settings(), "local_models", True)
    monkeypatch.setattr(get_settings(), "gemini_api_key", "test")

    async def chunks(**_):
        return [(BACKGROUND, 0.9)], EvidenceBasis.ABSTRACT_ONLY

    async def scores(pairs):
        return [{"entailment": 0.0, "contradiction": 0.99, "neutral": 0.01} for _ in pairs]

    monkeypatch.setattr(evidence, "retrieve_evidence", chunks)
    monkeypatch.setattr(nli, "score_pairs_async", scores)


async def test_confident_nli_contradiction_still_goes_to_llm(nli_contradicts, monkeypatch):
    async def llm(*_):
        return {"verdict": "SUPPORTED", "explanation": "Background sentence, not a finding.", "quote": ""}

    monkeypatch.setattr(client, "generate_json", llm)
    r = await support.judge_support(CLAIM, MATCH, abstract=BACKGROUND)
    assert r.verdict == SupportVerdict.SUPPORTED


async def test_nli_alone_never_accuses(nli_contradicts, monkeypatch):
    async def llm_down(*_):
        raise RuntimeError("503")

    monkeypatch.setattr(client, "generate_json", llm_down)
    r = await support.judge_support(CLAIM, MATCH, abstract=BACKGROUND)
    assert r.verdict == SupportVerdict.NEEDS_REVIEW


async def test_nli_failure_is_not_reported_as_a_score(monkeypatch):
    monkeypatch.setattr(get_settings(), "local_models", True)
    monkeypatch.setattr(get_settings(), "gemini_api_key", "test")

    async def chunks(**_):
        return [(BACKGROUND, 0.9)], EvidenceBasis.ABSTRACT_ONLY

    async def failed(pairs):
        return [{} for _ in pairs]

    async def llm(*_):
        return {"verdict": "UNSUPPORTED", "explanation": "Not stated.", "quote": ""}

    monkeypatch.setattr(evidence, "retrieve_evidence", chunks)
    monkeypatch.setattr(nli, "score_pairs_async", failed)
    monkeypatch.setattr(client, "generate_json", llm)
    r = await support.judge_support(CLAIM, MATCH, abstract=BACKGROUND)
    assert r.verdict == SupportVerdict.UNSUPPORTED and r.evidence and r.evidence.nli is None
