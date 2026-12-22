from app.models.schemas import ParsedReference
from app.pipeline.link_claims import link_claims


def test_and_colleagues_narrative_citation_links():
    ref = ParsedReference(ref_id="r1", raw="Richardson, J., Martinez, A., & Wong, P. (2023). Universal carbon pricing.",
                          authors=["Richardson, J.", "Martinez, A.", "Wong, P."], year=2023)
    claims, _ = link_claims("According to Richardson and colleagues (2023), a carbon tax could cut emissions by 40%.", [ref])
    assert [c.ref_ids for c in claims] == [["r1"]]
