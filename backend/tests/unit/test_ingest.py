"""PDF and file ingest: page breaks, line-break joining, unreadable files (real PDFs built with PyMuPDF)."""
import pytest

from app.pipeline.ingest import _fix_hyphens, ingest
from app.pipeline.parse_refs import split_references
from app.pipeline.sections import find_reference_section

fitz = pytest.importorskip("fitz")

REFS = [
    "Cooper, H., Robinson, J. C., & Patall, E. A. (2006). Does homework improve academic achievement? "
    "A synthesis of research, 1987-2003. Review of Educational Research, 76(1), 1-62.",
    "Hviid, A., Hansen, J. V., Frisch, M., & Melbye, M. (2019). Measles, mumps, rubella vaccination and autism: "
    "A nationwide cohort study. Annals of Internal Medicine, 170(8), 513-520.",
]


def _pdf(tmp_path, pages: list[str]):
    doc = fitz.open()
    for html in pages:
        doc.new_page().insert_htmlbox(fitz.Rect(72, 72, 400, 770), html, css="* {font-size: 11pt}")
    path = tmp_path / "essay.pdf"
    doc.save(str(path))
    return path


def test_references_heading_at_the_top_of_a_new_page_is_found(tmp_path):
    body = "<p>" + "Homework helps older pupils most (Cooper et al., 2006). " * 6 + "and that matters in higher education.</p>"
    refs = "<p>References</p>" + "".join(f'<p style="padding-left:36px;text-indent:-36px">{r}</p>' for r in REFS)
    result = ingest(path=_pdf(tmp_path, [body, refs]))
    found_body, block = find_reference_section(result.text)[:2]
    assert found_body.rstrip().endswith("higher education.")
    assert len(split_references(block)) == 2
    assert len(result.char_to_page) >= len(result.text) - 5 and result.char_to_page[-1] == 2


@pytest.mark.parametrize("broken,joined", [
    ("better achieve-\nment in class", "better achievement in class"),
    ("research, 1987-\n2003. Review", "research, 1987-2003. Review"),
    ("doi.org/10.1007/s11409-\n008-9029-x", "doi.org/10.1007/s11409-008-9029-x"),
    ("in self-\nregulated learning", "in self-regulated learning"),
    ("Smith-\nJones, A.", "Smith-Jones, A."),
    ("https://doi.org/10.1016/j.edurev.\n2016.11.003", "https://doi.org/10.1016/j.edurev.2016.11.003"),
    ("https://doi.org/10.3389/\nfpsyg.2022.913219", "https://doi.org/10.3389/fpsyg.2022.913219"),
    ("ar26. https://\ndoi.org/10.1187/cbe", "ar26. https://doi.org/10.1187/cbe"),
    ("https://doi.org/\n10.1145/3487050", "https://doi.org/10.1145/3487050"),
])
def test_line_breaks_inside_words_numbers_and_dois(broken, joined):
    assert _fix_hyphens(broken) == joined


@pytest.mark.parametrize("name,data", [("empty.txt", b""), ("blank.txt", b"   \n\n  "), ("photo.txt", bytes(range(256)) * 20)])
def test_unreadable_files_are_refused_not_reported_as_missing_references(tmp_path, name, data):
    p = tmp_path / name
    p.write_bytes(data)
    assert "no readable text" in ingest(path=p).error


def test_a_broken_word_file_does_not_leak_server_paths(tmp_path):
    p = tmp_path / "essay.docx"
    p.write_bytes(b"not a zip")
    err = ingest(path=p).error
    assert err and str(tmp_path) not in err and "/tmp" not in err


async def test_unpaywall_pdf_is_tried_when_the_openalex_pdf_fails(monkeypatch):
    from app.pipeline import evidence
    fetched: list[str] = []

    async def fetch(url):
        fetched.append(url)
        return "Sleep loss impairs working memory in adults. " * 3 if "unpaywall-pdf" in url else None

    async def unpaywall(doi, _):
        return "https://repo.example/unpaywall-pdf"

    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "local_models", False)  # rank lexically; don't load the embedder
    monkeypatch.setattr(evidence, "_fetch_oa_pdf", fetch)
    monkeypatch.setattr(evidence, "_get_oa_pdf_url", unpaywall)
    chunks, basis = await evidence.retrieve_evidence("sleep loss and memory", "10.1/x", "An abstract.", "https://publisher.example/blocked.pdf")
    assert fetched == ["https://publisher.example/blocked.pdf", "https://repo.example/unpaywall-pdf"]
    assert basis == "full_text" and chunks


async def test_unpaywall_landing_pages_are_not_treated_as_pdfs(monkeypatch):
    import httpx

    from app.pipeline import evidence

    def handler(request):
        return httpx.Response(200, json={"best_oa_location": {"url": "https://publisher.example/article", "url_for_pdf": None},
                                         "oa_locations": [{"url_for_pdf": "https://pmc.example/paper.pdf"}]})

    real = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    assert await evidence._get_oa_pdf_url("10.1/x", None) == "https://pmc.example/paper.pdf"


def test_sample_2_as_a_pdf_keeps_all_five_references(tmp_path):
    """'van Vliet, E. A.' starts an entry even though it begins with a lowercase prefix."""
    from pathlib import Path
    text = (Path(__file__).resolve().parents[2] / "samples" / "sample2_metacognition.txt").read_text(encoding="utf-8")
    body, refs = text.split("\nReferences\n")
    html = "".join(f"<p>{p}</p>" for p in body.split("\n\n") if p.strip())
    ref_html = "<p>References</p>" + "".join(f"<p>{r}</p>" for r in refs.split("\n\n") if r.strip())
    result = ingest(path=_pdf(tmp_path, [html, ref_html]))
    entries = split_references(find_reference_section(result.text)[1])
    assert len(entries) == 5 and entries[-1].startswith("van Vliet, E. A.")


@pytest.mark.parametrize("second", [
    "van Vliet, E. A. (2015). Flipped classes. CBE Life Sciences Education, 14(3).",
    "von Humboldt, A. (1999). On rivers. Nature, 1(2), 3-4.",
    "de la Cruz, M. (2010). Tides. Ocean Letters, 2, 1-9.",
    "van der Berg, J. (2012). Dunes. Coastal Studies, 3, 4-5.",
    "di Stefano, G. (2001). Bees. Insect Review, 5, 6-7.",
    "Östlund, K. (2018). Moss. Nordic Botany, 9, 1-2.",
    "Ñúñez, P. (2004). Rain. Andes Journal, 7, 8-9.",
])
def test_unindented_pdf_entries_with_prefixes_and_accents_split(second):
    block = "Brown, G. T. L. (2016). Student conceptions of feedback.\nBritish Journal of Educational Psychology, 86(4), 606-629.\n" + second
    assert len(split_references(block)) == 2
