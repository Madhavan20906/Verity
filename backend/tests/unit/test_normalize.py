"""DOI regex and text normalization unit tests."""
import re
import unicodedata

from app.util.normalize import extract_surnames, norm_authors, norm_for_match
from app.util.text import extract_doi, rebuild_abstract

DOI_RE = re.compile(r"10\.\d{4,9}/[^\s\"<>]+")


def clean_doi(raw: str) -> str:
    doi = DOI_RE.search(raw)
    if not doi:
        return ""
    return doi.group().rstrip(".,;)")


def test_doi_extraction():
    assert clean_doi("See Smith (2020), doi:10.1016/j.learninstr.2006.05.003.") == "10.1016/j.learninstr.2006.05.003"


def test_doi_with_trailing_paren():
    assert clean_doi("(10.1038/nature12345)") == "10.1038/nature12345"


def test_doi_not_present():
    assert clean_doi("No DOI here") == ""


def test_doi_short_prefix_rejected():
    assert clean_doi("10.123/something") == ""


def test_unicode_normalization():
    assert unicodedata.normalize("NFKC", "café") == "café"


def test_extract_doi_util():
    assert extract_doi("doi:10.1016/j.learninstr.2006.05.003") == "10.1016/j.learninstr.2006.05.003"
    assert extract_doi("no doi here") is None


def test_rebuild_abstract():
    inverted = {"The": [0, 7], "quick": [1], "fox": [2, 8], "brown": [4], "jumps": [5], "over": [6]}
    result = rebuild_abstract(inverted)
    assert "quick" in result
    assert "brown" in result


def test_rebuild_abstract_empty():
    assert rebuild_abstract({}) == ""


def test_norm_for_match():
    assert norm_for_match("Effect of Sleep on Memory!") == "effect of sleep on memory"


def test_extract_surnames():
    assert extract_surnames(["Smith, John", "Jones, Anna"]) == ["smith", "jones"]
    assert extract_surnames(["John Smith", "Anna Jones"]) == ["smith", "jones"]
    assert extract_surnames([]) == []
    assert extract_surnames(["Smith J", "Smith JB"]) == ["smith", "smith"]
    assert extract_surnames(["Joyce J. B. C. van Beers", "van Beers, J"]) == ["beers", "beers"]
    assert extract_surnames(["Petr Slavík", "Slavik, P"]) == ["slavik", "slavik"]


def test_norm_authors_deduplication():
    result = norm_authors(["Smith, J.", "Smith, John"])
    assert "smith" in result


def test_unicode_hyphen_in_surname():
    from app.util.normalize import extract_surnames
    assert extract_surnames(["Adam Okulicz‐Kozaryn"]) == extract_surnames(["Okulicz-Kozaryn, A"]) == ["okuliczkozaryn"]


def test_extract_doi_keeps_balanced_parentheses():
    from app.util.text import extract_doi
    assert extract_doi("doi:10.1044/1092-4388(2003/055)") == "10.1044/1092-4388(2003/055)"
    assert extract_doi("(see doi:10.1000/xyz123).") == "10.1000/xyz123"
