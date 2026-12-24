"""
Ingest: PDF / DOCX / plain text → normalized body text + metadata (§7.1).
Returns (text, page_count, char_to_page_map).
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

import structlog

log = structlog.get_logger()

_HYPHEN_RE = re.compile(r"(\S+)-\n(\S)")
# 10.1016/j.edurev.⏎2016.11.003, 10.3389/⏎fpsyg…, https://⏎doi.org/…, https://doi.org/⏎10.1…
_DOI_WRAP_RE = re.compile(r"(\b10\.\d{4,9}/(?:\S*[./_-])?|\bhttps?://(?:\S*/)?)\n(?=\S)")
# Words that keep their hyphen when a line breaks after it ("self-⏎regulated").
_HYPHEN_PREFIXES = {"self", "non", "well", "cross", "meta", "peer", "long", "short", "large", "full", "real", "evidence"}
_WS_RE = re.compile(r"[ \t]+")
_MULTI_NL = re.compile(r"\n{3,}")


@dataclass
class IngestResult:
    text: str                            # normalized body
    pages: int
    char_to_page: list[int] = field(default_factory=list)  # index → page number (1-based)
    source_type: str = "text"            # "pdf" | "docx" | "text"
    error: str | None = None


def _nfkc(text: str) -> str:
    t = unicodedata.normalize("NFKC", text)
    # smart quotes → ASCII
    _trans = {
        0x2018: 0x27, 0x2019: 0x27,  # curly single quotes -> ASCII
        0x201c: 0x22, 0x201d: 0x22,  # curly double quotes -> ASCII
        0x2013: 0x2d, 0x2014: 0x2d,  # en/em dash -> hyphen
        0x00ad: None,                  # soft hyphen -> delete
    }
    return t.translate(_trans)


def _fix_hyphens(text: str) -> str:
    """Rejoin words, numbers and DOIs that a PDF line break split. Only a lowercase word broken before a
    lowercase letter loses its hyphen (achieve-⏎ment); 1987-⏎2003, DOIs, URLs and "self-⏎regulated" keep it."""
    def join(m: re.Match[str]) -> str:
        left, right = m.group(1), m.group(2)
        word = re.sub(r"^\W+", "", left)
        if word.isalpha() and word.islower() and right.islower() and "/" not in left and word not in _HYPHEN_PREFIXES:
            return left + right
        return f"{left}-{right}"
    return _HYPHEN_RE.sub(join, _DOI_WRAP_RE.sub(r"\1", text))


def _build_page_map(page_texts: list[str]) -> tuple[str, list[int]]:
    """Concatenate page texts and build char→page mapping."""
    full = ""
    char_to_page: list[int] = []
    for page_num, page_text in enumerate(page_texts, 1):
        start = len(full)
        full += page_text + "\n"  # a heading at the top of a page ("References") must start its own line
        char_to_page.extend([page_num] * (len(full) - start))
    return full, char_to_page


def _detect_repeated_lines(page_texts: list[str], threshold: float = 0.5) -> set[str]:
    """Return lines that appear on more than threshold% of pages (headers/footers)."""
    from collections import Counter
    n = len(page_texts)
    if n < 3:
        return set()
    line_counts: Counter = Counter()
    for pt in page_texts:
        for line in set(pt.splitlines()):
            stripped = line.strip()
            if 3 < len(stripped) < 120:
                line_counts[stripped] += 1
    return {line for line, cnt in line_counts.items() if cnt / n > threshold}


def ingest_pdf(path: Path) -> IngestResult:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        return IngestResult(text="", pages=0, error="PyMuPDF not installed")

    try:
        doc = fitz.open(str(path))
    except Exception as e:
        log.warning("ingest.pdf_open_failed", error=type(e).__name__)
        return IngestResult(text="", pages=0, error="Verity couldn't open this PDF. It may be damaged or password-protected.")

    page_texts = [page.get_text("text") or "" for page in doc]
    doc.close()

    if not any(page_texts):
        return IngestResult(text="", pages=len(page_texts), error="This PDF has no selectable text. Please upload a text-layer PDF.")

    repeated = _detect_repeated_lines(page_texts)

    cleaned: list[str] = []
    for pt in page_texts:
        lines = [ln for ln in pt.splitlines() if ln.strip() not in repeated]
        cleaned.append("\n".join(lines))

    raw, char_to_page = _build_page_map(cleaned)
    text = _nfkc(_fix_hyphens(raw))
    text = _MULTI_NL.sub("\n\n", _WS_RE.sub(" ", text))

    return IngestResult(text=text, pages=len(page_texts), char_to_page=char_to_page, source_type="pdf")


def ingest_docx(path: Path) -> IngestResult:
    try:
        from docx import Document
    except ImportError:
        return IngestResult(text="", pages=0, error="python-docx not installed")

    try:
        doc = Document(str(path))
    except Exception as e:
        log.warning("ingest.docx_open_failed", error=type(e).__name__)
        return IngestResult(text="", pages=0, error="Verity couldn't open this Word file. Save it as .docx (not .doc) and try again.")

    paragraphs = [p.text for p in doc.paragraphs]
    # Include footnotes if present
    for _section in doc.sections:
        pass  # footnotes accessed via doc.element in full impl; skip for now

    text = _nfkc("\n\n".join(paragraphs))
    text = _MULTI_NL.sub("\n\n", _WS_RE.sub(" ", text))
    return IngestResult(text=text, pages=0, source_type="docx")


def ingest_text(raw: str) -> IngestResult:
    text = _nfkc(_fix_hyphens(raw))  # text copied out of a PDF keeps its line breaks
    text = _MULTI_NL.sub("\n\n", _WS_RE.sub(" ", text))
    return IngestResult(text=text, pages=0, source_type="text")


def ingest(path: Path | None = None, raw_text: str | None = None) -> IngestResult:
    """Entry point: auto-detect format. Empty files and images renamed .txt are refused, not 'no references'."""
    result = _ingest_any(path, raw_text)
    letters, chars = len(re.findall(r"[^\W\d_]", result.text)), len(re.findall(r"\S", result.text))
    if not result.error and (letters < 20 or letters < 0.5 * chars):  # real prose is mostly letters; binary isn't
        result.error = "Verity found no readable text in this file. Paste the essay, or upload a PDF, Word or text file."
    return result


def _ingest_any(path: Path | None, raw_text: str | None) -> IngestResult:
    if raw_text is not None:
        return ingest_text(raw_text)
    if path is None:
        return IngestResult(text="", pages=0, error="No input provided")
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        return ingest_pdf(path)
    if suffix in (".docx", ".doc"):
        return ingest_docx(path)
    # Treat as plain text
    try:
        return ingest_text(path.read_text(encoding="utf-8", errors="replace"))
    except Exception as e:
        log.warning("ingest.text_read_failed", error=type(e).__name__)
        return IngestResult(text="", pages=0, error="Verity couldn't read this file.")
