from app.pipeline.resolve import openalex, semantic_scholar


def test_openalex_record_with_explicit_nulls():
    # Real shape: Coutinho (2007) in Educate~ has no indexed source, and some authorships lack an author.
    w = {"id": "W1", "doi": None, "title": "T", "publication_year": 2007,
         "primary_location": {"source": None}, "authorships": [{"author": None}, {"author": {"display_name": "S. Coutinho"}}]}
    m = openalex._parse_work(w)
    assert (m.venue, m.authors, m.year) == ("", ["S. Coutinho"], 2007)
    assert openalex._parse_work({"id": "W2", "title": None, "primary_location": None}).title == ""


def test_semantic_scholar_record_with_explicit_nulls():
    m = semantic_scholar._parse_paper({"paperId": "p", "title": None, "venue": None, "authors": None, "externalIds": None})
    assert (m.title, m.venue, m.authors) == ("", "", [])


async def test_abstract_falls_back_to_semantic_scholar(monkeypatch):
    from app.models.schemas import ParsedReference, SourceMatch
    from app.pipeline.resolve import crossref, resolve

    m = SourceMatch(source="crossref", id="d", doi="10.1/x", title="Measles vaccination and autism", authors=["Hviid, A"],
                    year=2019, url="u", score=0)

    async def oa_blocked(doi):
        return None, None, None  # what a refused OpenAlex request looks like

    async def cr(doi):
        return m

    async def s2_abstract(doi):
        return "Conclusion: no increased risk."

    monkeypatch.setattr(resolve.openalex, "lookup_doi", oa_blocked)
    monkeypatch.setattr(crossref, "lookup_doi", cr)
    async def epmc_none(doi):
        return None

    monkeypatch.setattr(resolve.europepmc, "get_abstract", epmc_none)
    monkeypatch.setattr(resolve.semantic_scholar, "get_abstract", s2_abstract)
    ref = ParsedReference(ref_id="r1", raw="x", title="Measles vaccination and autism", authors=["Hviid, A."], year=2019, doi="10.1/x")
    _, _, _, abstract, _ = await resolve.resolve(ref)
    assert abstract == "Conclusion: no increased risk."
