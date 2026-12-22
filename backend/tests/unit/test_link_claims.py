from app.models.schemas import ParsedReference
from app.pipeline.link_claims import link_claims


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
