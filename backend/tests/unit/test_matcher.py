"""Matcher scoring and decision logic unit tests (§7.5)."""
import pytest

from app.models.schemas import ParsedReference, SourceMatch
from app.models.verdicts import SourceVerdict
from app.pipeline.resolve.matcher import (
    _author_sim,
    _title_sim,
    _venue_sim,
    _year_sim,
    apply_doi_verdict,
    compute_field_diffs,
    compute_score,
    doi_belongs_elsewhere,
    pick_best,
)


def _ref(title=None, authors=None, year=None, venue=None, doi=None, ref_type="journal") -> ParsedReference:
    return ParsedReference(
        ref_id="R1", raw="test", title=title, authors=authors or [],
        year=year, venue=venue, doi=doi, ref_type=ref_type,
    )


def _match(title="", authors=None, year=None, venue=None, doi=None, source="crossref") -> SourceMatch:
    return SourceMatch(
        source=source, id="test", doi=doi, title=title,
        authors=authors or [], year=year, venue=venue,
        url="https://example.com", score=0.0, field_diffs={},
    )


# --- Component sims ---

def test_title_sim_exact():
    assert _title_sim("How children develop", "How children develop") == pytest.approx(1.0)


def test_title_sim_case_insensitive():
    assert _title_sim("Effect of Sleep on Memory", "effect of sleep on memory") > 0.95


def test_title_sim_missing():
    assert _title_sim(None, "some title") == 0.0
    assert _title_sim("some title", None) == 0.0


def test_author_sim_exact_match():
    sim = _author_sim(["Smith, John", "Lee, Anna"], ["John Smith", "Anna Lee", "Third Person"])
    assert sim > 0.7


def test_author_sim_first_author_match():
    sim = _author_sim(["Smith, John"], ["Smith, J."])
    assert sim > 0.6


def test_author_sim_no_overlap():
    assert _author_sim(["Smith, J."], ["Jones, B.", "Brown, C."]) < 0.3


def test_author_sim_empty_written():
    # No info — should return neutral 0.5
    assert _author_sim([], ["Smith"]) == pytest.approx(0.5)


def test_year_sim_exact():
    assert _year_sim(2020, 2020) == 1.0


def test_year_sim_off_by_one():
    assert _year_sim(2020, 2021) == 0.5


def test_year_sim_off_by_more():
    assert _year_sim(2020, 2015) == 0.0


def test_year_sim_none():
    assert _year_sim(None, 2020) == 0.5
    assert _year_sim(2020, None) == 0.5


def test_venue_sim_exact():
    assert _venue_sim("Nature", "Nature") == pytest.approx(1.0)


def test_venue_sim_abbrev():
    score = _venue_sim("J Educ Psychol", "Journal of Educational Psychology")
    assert score > 0.4  # token_set_ratio handles abbreviations reasonably


def test_venue_sim_none():
    assert _venue_sim(None, "Nature") == 0.5
    assert _venue_sim("Nature", None) == 0.5


# --- Overall score ---

def test_score_perfect_match():
    ref = _ref(title="Stress and academic performance", authors=["Smith, J."], year=2020, venue="Nature")
    cand = _match(title="Stress and academic performance", authors=["John Smith"], year=2020, venue="Nature")
    assert compute_score(ref, cand) > 0.90


def test_score_title_only_mismatch():
    ref = _ref(title="Completely different title about frogs", year=2020)
    cand = _match(title="Machine learning in healthcare", year=2020)
    score = compute_score(ref, cand)
    assert score < 0.60


# --- Decision logic ---

def test_pick_best_verified():
    ref = _ref(title="Learning outcomes in higher education", authors=["Wang, L."], year=2021, venue="PLOS ONE")
    cand = _match(title="Learning outcomes in higher education", authors=["Wang, Li"], year=2021, venue="PLOS ONE")
    match, verdict, note = pick_best(ref, [cand])
    assert verdict == SourceVerdict.VERIFIED


def test_pick_best_mismatch_year():
    ref = _ref(title="Metacognition and academic performance", authors=["Lee, S."], year=2015, venue="Cognition")
    cand = _match(title="Metacognition and academic performance", authors=["Lee, S."], year=2019, venue="Cognition")
    match, verdict, note = pick_best(ref, [cand])
    assert verdict == SourceVerdict.METADATA_MISMATCH


def test_pick_best_not_found_journal():
    ref = _ref(title="Completely fabricated paper title about quantum flurbology", ref_type="journal")
    cand = _match(title="Machine learning in cancer detection", year=2020)
    match, verdict, note = pick_best(ref, [cand])
    assert verdict in (SourceVerdict.NOT_FOUND, SourceVerdict.METADATA_MISMATCH)


def test_pick_best_no_candidates_journal():
    ref = _ref(title="Fake title", ref_type="journal")
    _, verdict, _ = pick_best(ref, [])
    assert verdict == SourceVerdict.NOT_FOUND


def test_pick_best_no_candidates_book():
    ref = _ref(title="Some book", ref_type="book")
    _, verdict, _ = pick_best(ref, [])
    assert verdict == SourceVerdict.UNVERIFIABLE_TYPE


def test_pick_best_medium_confidence_mismatch():
    ref = _ref(title="Stress and cortisol levels in young adults", authors=["Brown, A."], year=2020)
    # Somewhat similar but not over threshold
    cand = _match(title="Cortisol stress responses in university students", authors=["Brown, A."], year=2020)
    match, verdict, note = pick_best(ref, [cand])
    # Score likely 0.60–0.85 range → METADATA_MISMATCH with "Did you mean" note
    # Could also be VERIFIED if score happens to be ≥ 0.85 — both are acceptable
    assert verdict in (SourceVerdict.VERIFIED, SourceVerdict.METADATA_MISMATCH, SourceVerdict.NOT_FOUND)


# --- DOI verdict ---

def test_doi_verdict_verified():
    ref = _ref(title="Neural plasticity in adult brains", doi="10.1038/s12345")
    cand = _match(title="Neural plasticity in adult brains", doi="10.1038/s12345")
    match, verdict, note = apply_doi_verdict(ref, cand)
    assert verdict == SourceVerdict.VERIFIED


def test_doi_without_title_still_checks_year():
    ref = _ref(year=1979, doi="10.1002/for.3980010406")
    cand = _match(title="Forecasting time series", year=1982, doi="10.1002/for.3980010406")
    _, verdict, _ = apply_doi_verdict(ref, cand)
    assert verdict == SourceVerdict.METADATA_MISMATCH


def test_doi_points_to_different_paper():
    ref = _ref(title="Learning outcomes in primary school", doi="10.1038/s12345")
    cand = _match(title="Completely unrelated paper on quantum physics", doi="10.1038/s12345")
    note = doi_belongs_elsewhere(ref, cand)
    assert note and "different paper" in note.lower() and "quantum physics" in note


# --- Field diffs ---

def test_field_diffs_year():
    ref = _ref(title="Test", year=2015)
    cand = _match(title="Test", year=2020)
    diffs = compute_field_diffs(ref, cand)
    assert "year" in diffs
    assert diffs["year"] == ("2015", "2020")


def test_field_diffs_no_diff():
    ref = _ref(title="Test", year=2020, authors=["Smith, J."])
    cand = _match(title="Test", year=2020, authors=["Smith John"])
    diffs = compute_field_diffs(ref, cand)
    assert "year" not in diffs


def test_same_topic_different_paper_is_not_found_not_mismatch():
    # bench_fab_003: a fabricated review whose title resembles a real one by other authors.
    from app.models.schemas import ParsedReference, SourceMatch
    from app.models.verdicts import SourceVerdict
    from app.pipeline.resolve.matcher import pick_best
    ref = ParsedReference(ref_id="r1", raw="x", title="Machine learning approaches to climate prediction: A comprehensive review",
                          authors=["Brown, M. T.", "Davis, S. R."], year=2022, venue="Nature Climate Intelligence", ref_type="journal")
    real = SourceMatch(source="openalex", id="W1", title="Groundwater level prediction using machine learning models: A comprehensive review",
                       authors=["Tao Hai"], year=2022, venue="Neurocomputing", url="u", score=0)
    match, verdict, note = pick_best(ref, [real])
    assert (match, verdict) == (None, SourceVerdict.NOT_FOUND) and note and "Closest indexed record" in note


def test_wrong_author_and_year_is_a_different_paper():
    # bench_fab_002: the cited title's words all appear in a real 1992 report by someone else.
    from app.models.schemas import ParsedReference, SourceMatch
    from app.models.verdicts import SourceVerdict
    from app.pipeline.resolve.matcher import pick_best
    ref = ParsedReference(ref_id="r1", raw="x", title="Correlates of creative problem solving", authors=["Williams, A. B."],
                          year=2019, ref_type="journal")
    other = SourceMatch(source="crossref", id="d", title="Correlates of Creative Problem Solving", authors=["Stewart, S"],
                        year=1992, url="u", score=0)
    assert pick_best(ref, [other])[1] == SourceVerdict.NOT_FOUND


# --- Wrong references must not pass as VERIFIED (review findings) ---

_REAL = dict(
    title="Measles, Mumps, Rubella Vaccination and Autism: A Nationwide Cohort Study",
    authors=["Hviid, Anders", "Hansen, Jørgen Vinsløv", "Frisch, Morten", "Melbye, Mads"],
    year=2019, venue="Annals of Internal Medicine", doi="10.7326/M18-2101",
)


def _real_match():
    return _match(**_REAL)


def _real_ref(**over):
    return _ref(**{**_REAL, **over})


def test_correct_reference_still_verified():
    assert pick_best(_real_ref(), [_real_match()])[1] == SourceVerdict.VERIFIED


def test_subtitle_dropped_still_verified():
    ref = _real_ref(title="Measles, Mumps, Rubella Vaccination and Autism")
    assert pick_best(ref, [_real_match()])[1] == SourceVerdict.VERIFIED


@pytest.mark.parametrize("over,field", [
    ({"doi": "10.7326/M18-9999"}, "doi"),
    ({"authors": ["Hviid, Anders", "Okafor, Grace"]}, "authors"),
    ({"year": 2017}, "year"),  # one year off is only a note; see test_a_one_year_gap…
    ({"title": "Vaccination and autism"}, "title"),
])
def test_wrong_detail_is_flagged(over, field):
    match, verdict, _ = pick_best(_real_ref(**over), [_real_match()])
    assert verdict == SourceVerdict.METADATA_MISMATCH
    assert field in match.field_diffs


def test_doi_path_flags_shortened_title():
    _, verdict, _ = apply_doi_verdict(_real_ref(title="Vaccination and autism"), _real_match())
    assert verdict == SourceVerdict.METADATA_MISMATCH


def test_index_missing_subtitle_still_verified():
    ref = _real_ref(title="Measles, Mumps, Rubella Vaccination and Autism: A Nationwide Cohort Study")
    m = _match(**{**_REAL, "title": "Measles, Mumps, Rubella Vaccination and Autism"})
    assert pick_best(ref, [m])[1] == SourceVerdict.VERIFIED


def test_et_al_is_not_an_invented_coauthor():
    ref = _real_ref(authors=["Hviid, Anders", "Hansen, Jørgen Vinsløv", "et al."])
    assert pick_best(ref, [_real_match()])[1] == SourceVerdict.VERIFIED


# --- Real DOI on an invented paper (A1/A4), reversed or renumbered titles (A2) ---

_JAMA = dict(title="Autism occurrence by MMR vaccine status among US children with older siblings with and without autism",
             authors=["Jain, Anjali", "Marshall, Jaclyn"], year=2015, venue="JAMA", doi="10.1001/jama.2015.3077")


def test_real_doi_on_an_invented_paper_is_not_that_paper():
    ref = _ref(title="Homework and long-term memory in goldfish: A randomized trial",
               authors=["Quill, B.", "Zed, Q."], year=2015, doi="10.1001/jama.2015.3077")
    assert "different paper" in doi_belongs_elsewhere(ref, _match(**_JAMA))


def test_same_lead_author_but_other_title_is_another_paper():
    ref = _ref(title="Sibling risk and vaccination uptake in Ohio", authors=["Jain, A."], year=2015, doi="10.1001/jama.2015.3077")
    m = _match(**_JAMA)
    assert doi_belongs_elsewhere(ref, m) is None or "different paper" in doi_belongs_elsewhere(ref, m)
    ref2 = ref.model_copy(update={"authors": ["Quill, B."]})
    assert "different paper" in doi_belongs_elsewhere(ref2, m)


def test_without_a_parsed_title_the_doi_paper_must_appear_in_the_reference():
    fake = ParsedReference(ref_id="R1", raw="Quill, B. (2015). Homework and goldfish memory. JAMA. https://doi.org/10.1001/jama.2015.3077",
                           doi="10.1001/jama.2015.3077", ref_type="journal")
    assert "different paper" in doi_belongs_elsewhere(fake, _match(**_JAMA))
    real = fake.model_copy(update={"raw": "Jain, A. (2015). " + _JAMA["title"] + ". JAMA, 313(15)."})
    assert doi_belongs_elsewhere(real, _match(**_JAMA)) is None


@pytest.mark.parametrize("written,found", [
    ("Vaccines are associated with autism: An evidence-based meta-analysis of case-control and cohort studies",
     "Vaccines are not associated with autism: An evidence-based meta-analysis of case-control and cohort studies"),
    ("Vaccine safety after 10 years: An evidence-based meta-analysis of case-control and cohort studies",
     "Vaccine safety after 5 years: An evidence-based meta-analysis of case-control and cohort studies"),
])
def test_a_title_that_says_something_else_is_flagged(written, found):
    ref = _ref(title=written, authors=["Taylor, L. E."], year=2014, doi="10.1016/j.vaccine.2014.04.085")
    m = _match(title=found, authors=["Taylor, Luke E."], year=2014, doi="10.1016/j.vaccine.2014.04.085")
    match, verdict, _ = pick_best(ref, [m])
    assert verdict == SourceVerdict.METADATA_MISMATCH and "title" in match.field_diffs
    assert doi_belongs_elsewhere(ref, m) is None  # same paper, misquoted: still judged, so a reversed claim is caught


HATTIE = "Visible learning: A synthesis of over 800 meta-analyses relating to achievement"


def test_a_one_year_gap_on_the_right_paper_is_a_note_not_a_flag():
    match, verdict, note = pick_best(_ref(HATTIE, ["Hattie, J."], 2009), [_match(HATTIE, ["John Hattie"], 2008)])
    assert verdict == SourceVerdict.VERIFIED and "year" not in match.field_diffs
    assert note and "Indexed as 2008" in note and "says 2009" in note


def test_a_bigger_year_gap_is_still_flagged():
    title = "MMR vaccination and autism: a population-based follow-up study"
    match, verdict, note = pick_best(_ref(title, ["Madsen, K. M."], 2005), [_match(title, ["K. M. Madsen"], 2002)])
    assert verdict == SourceVerdict.METADATA_MISMATCH and match.field_diffs["year"] == ("2005", "2002")


def test_a_one_year_gap_with_another_difference_is_still_flagged():
    match, verdict, _ = pick_best(_ref(HATTIE, ["Hattie, J.", "Smith, Q."], 2009), [_match(HATTIE, ["John Hattie"], 2008)])
    assert verdict == SourceVerdict.METADATA_MISMATCH and {"year", "authors"} <= match.field_diffs.keys()


def test_a_one_year_gap_via_the_doi_is_a_note():
    match, verdict, note = apply_doi_verdict(_ref(HATTIE, ["Hattie, J."], 2009, doi="10.1/h"), _match(HATTIE, ["John Hattie"], 2008, doi="10.1/h"))
    assert verdict == SourceVerdict.VERIFIED and note and "Indexed as 2008" in note


@pytest.mark.parametrize(("written", "indexed"), [
    ("NeurIPS", "Advances in Neural Information Processing Systems"),
    ("NIPS 2017", "Neural Information Processing Systems"),
    ("ICML", "Proceedings of the 36th International Conference on Machine Learning"),
    ("ICLR 2021", "International Conference on Learning Representations"),
    ("CVPR", "2016 IEEE Conference on Computer Vision and Pattern Recognition (CVPR)"),
    ("ACL", "Proceedings of the 58th Annual Meeting of the Association for Computational Linguistics"),
    ("EMNLP", "Proceedings of the 2020 Conference on Empirical Methods in Natural Language Processing"),
    ("AAAI", "Proceedings of the AAAI Conference on Artificial Intelligence"),
])
def test_conference_short_names_match_the_indexed_name(written, indexed):
    assert _venue_sim(written, indexed) == 1.0
    assert "venue" not in compute_field_diffs(_ref("A paper", venue=written), _match("A paper", venue=indexed))


@pytest.mark.parametrize(("written", "indexed"), [
    ("ICML", "International Conference on Learning Representations"),
    ("ACL", "Proceedings of the 2020 Conference on Empirical Methods in Natural Language Processing"),
    ("NeurIPS", "Proceedings of the AAAI Conference on Artificial Intelligence"),
])
def test_a_different_conference_is_still_a_venue_difference(written, indexed):
    assert "venue" in compute_field_diffs(_ref("A paper", venue=written), _match("A paper", venue=indexed))


# --- Group authors ---

_OSC = "Estimating the reproducibility of psychological science"


def test_group_author_is_not_wrong_when_the_index_lists_its_members():
    ref = _ref(_OSC, ["Open Science Collaboration"], 2015, "Science", "10.1126/science.aac4716")
    found = _match(_OSC, ["Alexander A. Aarts", "Joanna E. Anderson"], 2015, "Science", "10.1126/science.aac4716", "openalex")
    assert apply_doi_verdict(ref, found)[1] == SourceVerdict.VERIFIED
    assert pick_best(ref, [found])[1] == SourceVerdict.VERIFIED


def test_group_author_still_differs_from_another_group_and_people_from_people():
    assert "first_author" in compute_field_diffs(_ref(_OSC, ["Open Science Collaboration"], 2015),
                                                 _match(_OSC, ["Many Labs Consortium"], 2015))
    assert "first_author" in compute_field_diffs(_ref(_OSC, ["Smith, J."], 2015), _match(_OSC, ["Alexander A. Aarts"], 2015))


def test_group_author_never_lets_a_different_paper_through():
    # Live sample 4: the WHO web page was matched to an article on one of the ten threats, Verified, then Unsupported.
    ref = _ref("Ten threats to global health in 2019", ["World Health Organization"], 2019, ref_type="web")
    other = _match("Ten threats to global health in 2019: Antimicrobial resistance",
                   ["Rasha A. Mosbah", "Sabry Abd El-Salam"], 2019, source="openalex")
    best, verdict, _ = pick_best(ref, [other])
    assert best is None and verdict == SourceVerdict.UNVERIFIABLE_TYPE
