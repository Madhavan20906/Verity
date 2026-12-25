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
        return {"verdict": "SUPPORTED", "explanation": "Background sentence, not a finding.", "quote": BACKGROUND}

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


def test_in_source_ignores_punctuation_and_rejects_invented_quotes():
    from app.pipeline.support import _in_source
    chunks = [("The adjusted hazard ratio was 0.93 (95% CI, 0.85–1.01).", 0.8)]
    assert _in_source("adjusted hazard ratio was 0.93 (95% CI, 0.85-1.01)", chunks)
    assert not _in_source("vaccinated children had a 20% higher risk of autism", chunks)


async def test_invented_quote_is_never_vouched_for(nli_contradicts, monkeypatch):
    async def llm(*_):
        return {"verdict": "SUPPORTED", "explanation": "Clearly stated.", "quote": "Vaccines were shown to cause autism in every child."}

    monkeypatch.setattr(client, "generate_json", llm)
    r = await support.judge_support(CLAIM, MATCH, abstract=BACKGROUND)
    assert r.verdict == SupportVerdict.NEEDS_REVIEW
    assert r.evidence.quote == BACKGROUND  # the real passage, not the invented one


def test_in_source_accepts_sentences_joined_from_one_source():
    from app.pipeline.support import _in_source
    chunks = [("We studied all children. Methods were standard.", 0.5), ("There was no association.", 0.5)]
    assert _in_source("We studied all children. There was no association.", chunks)
    assert not _in_source("We studied all children. Vaccines caused autism.", chunks)


TAYLOR = "The findings suggest that vaccinations are not associated with the development of autism or autism spectrum disorder."


async def test_a_quote_that_cuts_off_a_not_is_not_vouched_for(monkeypatch):
    # The judge quoted the source with its "not" cut off and answered Supported; that used to pass as verified.
    monkeypatch.setattr(get_settings(), "local_models", False)
    monkeypatch.setattr(get_settings(), "gemini_api_key", "test")

    async def chunks(**_):
        return [("Vaccines are widely studied. " + TAYLOR, 0.9)], EvidenceBasis.ABSTRACT_ONLY

    async def llm(*_):
        return {"verdict": "SUPPORTED", "explanation": "Stated.", "quote": "associated with the development of autism"}

    monkeypatch.setattr(evidence, "retrieve_evidence", chunks)
    monkeypatch.setattr(client, "generate_json", llm)
    r = await support.judge_support(CLAIM, MATCH, abstract=TAYLOR)
    assert r.verdict == SupportVerdict.NEEDS_REVIEW
    assert r.evidence.quote == TAYLOR and r.evidence.quote_verified  # the whole sentence, "not" included


async def test_a_fair_partial_quote_is_shown_as_its_full_sentence(monkeypatch):
    monkeypatch.setattr(get_settings(), "local_models", False)
    monkeypatch.setattr(get_settings(), "gemini_api_key", "test")

    async def chunks(**_):
        return [("Vaccines are widely studied. " + TAYLOR, 0.9)], EvidenceBasis.ABSTRACT_ONLY

    async def llm(*_):
        return {"verdict": "SUPPORTED", "explanation": "Stated.", "quote": "are not associated with the development of autism"}

    monkeypatch.setattr(evidence, "retrieve_evidence", chunks)
    monkeypatch.setattr(client, "generate_json", llm)
    r = await support.judge_support(CLAIM, MATCH, abstract=TAYLOR)
    assert r.verdict == SupportVerdict.SUPPORTED and r.evidence.quote == TAYLOR


def test_expand_quote_handles_joined_sentences_and_contractions():
    from app.pipeline.support import _expand_quote
    chunks = [("We studied all children. Methods were standard.", 0.5), ("The vaccine didn't raise the risk.", 0.5)]
    full, dropped = _expand_quote("We studied all children. raise the risk", chunks)
    assert full == "We studied all children. The vaccine didn't raise the risk." and dropped
    assert _expand_quote("didn't raise the risk", chunks) == ("The vaccine didn't raise the risk.", False)
