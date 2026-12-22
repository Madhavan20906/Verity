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
