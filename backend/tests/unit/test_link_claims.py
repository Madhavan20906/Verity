import pytest

from app.models.schemas import ParsedReference
from app.pipeline.link_claims import link_claims
from app.pipeline.parse_refs import split_references
from app.pipeline.sections import find_reference_section


def test_and_colleagues_narrative_citation_links():
    ref = ParsedReference(ref_id="r1", raw="Richardson, J., Martinez, A., & Wong, P. (2023). Universal carbon pricing.",
                          authors=["Richardson, J.", "Martinez, A.", "Wong, P."], year=2023)
    claims, _ = link_claims("According to Richardson and colleagues (2023), a carbon tax could cut emissions by 40%.", [ref])
    assert [c.ref_ids for c in claims] == [["r1"]]


def _ref(rid, authors, year):
    return ParsedReference(ref_id=rid, raw="x", authors=authors, year=year)


def test_three_authors_unicode_names_and_leading_words():
    refs = [_ref("r1", ["Cooper, H.", "Robinson, J. C.", "Patall, E. A."], 2006), _ref("r2", ["Dignath, C.", "Büttner, G."], 2008),
            _ref("r3", ["Jacobson, M. Z."], 2017), _ref("r4", ["Okulicz-Kozaryn, A."], 2015), _ref("r5", ["Müller, K."], 2020)]
    body = ("Cooper, Robinson, and Patall (2006) reviewed 60 studies. A meta-analysis by Dignath and Büttner (2008) found gains. "
            "However, Jacobson et al. (2017) disagreed. Luxury cars do not buy happiness (Okulicz‐Kozaryn et al., 2015). "
            "One study confirmed it (Müller, 2020). Another used three authors (Cooper, Robinson, & Patall, 2006).")
    claims, _ = link_claims(body, refs)
    assert [c.ref_ids for c in claims] == [["r1"], ["r2"], ["r3"], ["r4"], ["r5"], ["r1"]]


def test_parenthetical_does_not_fall_back_to_later_authors():
    claims, _ = link_claims("A finding was reported (Lee & Smith, 2020).", [_ref("r1", ["Smith, J."], 2020)])
    assert claims == []


_LISTED = [_ref("r1", ["Smith, J."], 2020), _ref("r2", ["van der Berg, A."], 2019), _ref("r3", ["Lee, K."], 2018),
           _ref("r4", ["Smith, J."], 2017), _ref("r5", ["World Health Organization"], 2019)]


@pytest.mark.parametrize(("cite", "expected"), [
    ("(Smith, 2020, p. 45)", ["r1"]),
    ("(Smith, 2020, pp. 1990-1995)", ["r1"]),
    ("(see Smith, 2020)", ["r1"]),
    ("(e.g., Smith, 2020)", ["r1"]),
    ("(Smith, 2020; see also Lee, 2018)", ["r1", "r3"]),
    ("(Smith, 2020, p. 4; Lee, 2018)", ["r1", "r3"]),
    ("(Smith, 2017, 2020)", ["r4", "r1"]),
    ("(van der Berg, 2019)", ["r2"]),
    ("(World Health Organization, 2019)", ["r5"]),
    ("(Smith et al. 2020)", ["r1"]),
    ("(Lee 45)", ["r3"]),
    ("(Lee 45-47)", ["r3"]),
    ("[1, p. 5]", ["r1"]),
])
def test_common_citation_formats_link(cite, expected):
    claims, _ = link_claims(f"Homework improves grades {cite}. Another sentence follows.", _LISTED)
    assert [c.ref_ids for c in claims] == [expected]


@pytest.mark.parametrize("lead", ["Smith (2020, p. 4)", "Smith's (2020)"])
def test_narrative_with_page_or_possessive_links(lead):
    claims, _ = link_claims(f"{lead} work found that homework improves grades.", _LISTED)
    assert [c.ref_ids for c in claims] == [["r1"]]


@pytest.mark.parametrize("text", ["(n = 2020)", "(Smith 45)", "(Table 2)", "(Jones & Smith, 2020)", "(Smith, 1999)", "(2020)", "(Lee, 1999)"])
def test_brackets_that_do_not_name_one_listed_reference_stay_unlinked(text):
    claims, _ = link_claims(f"Homework improves grades {text}.", _LISTED)  # "(Smith 45)" is ambiguous: two Smiths
    assert claims == []


@pytest.mark.parametrize("heading", ["References:", "**References**", "**References:**", "## Works Cited"])
def test_reference_headings_pasted_from_chatbots(heading):
    body, refs = find_reference_section(f"Body text.\n\n{heading}\n\nSmith, J. (2020). T.")
    assert body == "Body text." and "Smith" in refs


@pytest.mark.parametrize("heading", ["References", "**References**", "## Works Cited", "Literature Cited", "Reference List:"])
@pytest.mark.parametrize("numbers", [("", ""), ("1. ", "2. "), ("[1] ", "[2] ")])
def test_the_heading_is_not_counted_as_a_reference(heading, numbers):
    entries = ["Smith, J. (2020). A first title. Journal A.", "Lee, K. (2018). A second title. Journal B."]
    listed = "\n\n".join(n + e for n, e in zip(numbers, entries, strict=True))
    _, refs = find_reference_section(f"Body text.\n\n{heading}\n\n{listed}")
    assert split_references(refs) == entries
