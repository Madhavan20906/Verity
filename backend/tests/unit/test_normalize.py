"""DOI regex and text normalization unit tests."""
import re
import unicodedata

DOI_RE = re.compile(r'10\.\d{4,9}/[^\s"<>]+')


def clean_doi(raw: str) -> str:
    """Strip trailing punctuation that isn't part of the DOI."""
    doi = DOI_RE.search(raw)
    if not doi:
        return ""
    return doi.group().rstrip(".,;)")


def normalize_unicode(text: str) -> str:
    return unicodedata.normalize("NFKC", text)


def test_doi_extraction():
    assert clean_doi("See Smith (2020), doi:10.1016/j.learninstr.2006.05.003.") == "10.1016/j.learninstr.2006.05.003"


def test_doi_with_trailing_paren():
    assert clean_doi("(10.1038/nature12345)") == "10.1038/nature12345"


def test_doi_not_present():
    assert clean_doi("No DOI here") == ""


def test_doi_short_prefix_rejected():
    # 10.123 has only 3 digits after the dot — not a valid DOI
    assert clean_doi("10.123/something") == ""


def test_unicode_normalization():
    assert normalize_unicode("‘smart’") == "‘smart’"  # NFKC preserves content
    assert normalize_unicode("café") == "café"
