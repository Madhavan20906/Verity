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


PDF_APA = """Cooper, H., Robinson, J. C., & Patall, E. A. (2006). Does homework improve academic
achievement? A synthesis of research, 1987-2003. Review of Educational Research,
76(1), 1-62. https://doi.org/10.3102/00346543076001001
Hviid, A., Hansen, J. V., Frisch, M., &
Melbye, M. (2019). Measles, mumps, rubella vaccination and autism: A nationwide
cohort study. Annals of Internal Medicine, 170(8), 513-520.
World Health Organization. (2021). World health statistics 2021: Monitoring health for the
SDGs. WHO.
Lo, J. C., Groeger, J. A., Santhi, N., Arbon, E. L., Lazar, A. S., Hasan, S., & Dijk, D.-J.
(2012). Effects of partial and acute total sleep deprivation on performance. PLoS ONE,
7(9), e45987."""

PDF_MLA = """Cooper, Harris, et al. "Does Homework Improve Academic Achievement?" Review of
Educational Research, vol. 76, no. 1, 2006, pp. 1-62.
Hviid, Anders, et al. "Measles, Mumps, Rubella Vaccination and Autism." Annals of
Internal Medicine, vol. 170, no. 8, 2019, pp. 513-520."""


def test_pdf_reference_lists_without_indents_split_per_entry():
    """PDF text loses hanging indents; a wrapped line is not a new reference."""
    apa = split_references(PDF_APA)
    assert [e.split(",")[0].split(".")[0] for e in apa] == ["Cooper", "Hviid", "World Health Organization", "Lo"]
    assert "Melbye, M. (2019)" in apa[1] and apa[3].endswith("e45987.")
    assert [e[:6] for e in split_references(PDF_MLA)] == ["Cooper", "Hviid,"]


def test_a_huge_numeric_range_is_capped_at_the_reference_count():
    refs = [_ref(f"r{i}", [f"Author{i}, A."], 2020) for i in range(1, 4)]
    claims, _ = link_claims("Many studies agree [1-20000000].", refs)
    assert claims[0].ref_ids == ["r1", "r2", "r3"]


def test_dehyphenation_keeps_words_whole():
    from app.pipeline.ingest import _fix_hyphens

    assert _fix_hyphens("better achieve-\nment in class") == "better achievement in class"


def test_a_follow_on_sentence_is_part_of_the_claim():
    ref = _ref("r1", ["Cooper, H.", "Robinson, J. C.", "Patall, E. A."], 2006)
    body = ("Cooper, Robinson, and Patall (2006) conducted the most comprehensive meta-analysis, reviewing over 60 studies. "
            "They found that homework had a positive effect on achievement. This suggests readiness matters.\n\n"
            "They also wrote a second paper.")
    claims, _ = link_claims(body, [ref])
    assert len(claims) == 1
    assert claims[0].text.endswith("positive effect on achievement.")
    assert body[claims[0].start:claims[0].end].endswith("positive effect on achievement.")


def test_a_follow_on_with_its_own_citation_is_not_merged():
    refs = [_ref("r1", ["Cooper, H."], 2006), _ref("r2", ["Smith, J."], 2010)]
    claims, _ = link_claims("Cooper (2006) reviewed 60 studies. They found gains (Smith, 2010).", refs)
    assert [c.text for c in claims] == ["Cooper (2006) reviewed 60 studies.", "They found gains (Smith, 2010)."]


def test_citations_missing_from_the_reference_list_are_reported():
    from app.pipeline.link_claims import unlisted_citations

    refs = [_ref("r1", ["Cooper, H."], 2006), _ref("r2", ["Hviid, A."], 2019)]
    body = ("Homework helps (Cooper, 2006; Smith, 2020). Lee et al. (2019) disagreed. In January (2020) a review "
            "appeared. Vaccines are safe (Hviid et al., 2019, p. 4). See also [3] and [1].")
    assert unlisted_citations(body, refs) == ["(Smith, 2020)", "Lee et al. (2019)", "[3]"]


def test_references_never_cited_are_returned():
    refs = [_ref("r1", ["Cooper, H."], 2006), _ref("r2", ["Hviid, A."], 2019)]
    _, uncited = link_claims("Homework helps (Cooper, 2006).", refs)
    assert uncited == ["r2"]


AUDIT = ("MMR vaccination was not associated with autism in a Danish cohort (Hviid et al., 2019), "
         "but homework had a positive influence on achievement in US studies (Cooper et al., 2006).")
HVIID = _ref("r3", ["Hviid, A.", "Hansen, J. V."], 2019)
COOPER = _ref("r4", ["Cooper, H.", "Robinson, J. C."], 2006)


def test_each_citation_gets_the_text_since_the_previous_one():
    from app.pipeline.link_claims import claim_part

    assert claim_part(AUDIT, HVIID) == "MMR vaccination was not associated with autism in a Danish cohort"
    assert claim_part(AUDIT, COOPER) == "homework had a positive influence on achievement in US studies"


def test_narrative_citations_take_the_text_after_the_name():
    from app.pipeline.link_claims import claim_part

    s = "Hviid et al. (2019) found no link with autism in Denmark, whereas Cooper et al. (2006) found that homework helps older pupils."
    assert claim_part(s, HVIID) == "found no link with autism in Denmark"
    assert claim_part(s, COOPER) == "found that homework helps older pupils."


@pytest.mark.parametrize("sentence", [
    "Vaccines are safe (Hviid et al., 2019).",  # one citation: the whole sentence is the part
    "Hviid et al. (2019) found no link, and homework helps (Cooper et al., 2006).",  # mixed styles
    "Safe (Hviid et al., 2019), but homework helps older pupils (Cooper et al., 2006).",  # Hviid's part is one word
    "Not linked to autism in Denmark (Hviid et al., 2019), as Hviid et al. (2019) and others confirm (Cooper et al., 2006).",
])
def test_unsafe_splits_keep_the_whole_sentence(sentence):
    from app.pipeline.link_claims import claim_part

    assert claim_part(sentence, HVIID) is None


def test_a_grouped_bracket_shares_the_text_before_it():
    from app.pipeline.link_claims import claim_part

    s = "Homework helps older pupils most (Cooper et al., 2006; Hviid et al., 2019), and later work agrees (Smith, 2020)."
    assert claim_part(s, COOPER) == claim_part(s, HVIID) == "Homework helps older pupils most"


def test_ieee_bracketed_range_links_every_reference():
    refs = [ParsedReference(ref_id=f"r{i}", raw=f"[{i}] A paper.") for i in (1, 2, 3)]
    claims, uncited = link_claims("Gains were found [1]–[3].", refs)
    assert [c.ref_ids for c in claims] == [["r1", "r2", "r3"]] and uncited == []
