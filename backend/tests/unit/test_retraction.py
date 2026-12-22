from app.pipeline.resolve.crossref import retraction_from_work


def _n(t, doi, y):
    return {"type": t, "DOI": doi, "source": "retraction-watch", "updated": {"date-parts": [[y, 1, 1]]}}


def test_updated_by_retraction_beats_correction():
    # Shape of the real Wakefield 1998 Lancet record.
    work = {"updated-by": [_n("correction", "c/1", 2004), _n("retraction", "r/1", 2010)]}
    assert retraction_from_work(work) == {"type": "retraction", "notice_doi": "r/1", "date": 2010, "source": "retraction-watch"}


def test_correction_alone_is_not_a_flag():
    assert retraction_from_work({"updated-by": [_n("correction", "c/1", 2004)]}) is None


def test_expression_of_concern():
    assert retraction_from_work({"updated-by": [_n("expression-of-concern", "e/1", 2020)]})["type"] == "expression-of-concern"


def test_relation_and_clean_record():
    assert retraction_from_work({"relation": {"is-retracted-by": [{"id": "r/2"}]}})["notice_doi"] == "r/2"
    assert retraction_from_work({}) is None


async def test_crossref_429_is_retried_not_treated_as_missing():
    import httpx

    from app.pipeline.resolve import crossref

    replies = iter([httpx.Response(429), httpx.Response(200, json={"message": {"DOI": "10.1/x"}})])
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda _: next(replies))) as client:
        assert await crossref._get(client, "https://api.crossref.org/works/10.1/x", {}) == {"message": {"DOI": "10.1/x"}}
