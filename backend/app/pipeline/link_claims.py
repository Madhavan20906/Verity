"""
Claim linking: map in-text citation markers to reference entries and claim spans (§7.4).
Handles: numeric [3], [1-4], [2,5]; author-year (Smith, 2020), (Smith et al., 2020).
"""
from __future__ import annotations

import re

import structlog

from ..models.schemas import ClaimSpan, ParsedReference

log = structlog.get_logger()

# --- Numeric markers ---
_NUMERIC_RE = re.compile(
    r"\[(\d+(?:[,\s\-–]+\d+)*)\]"   # [3], [1,2], [1-4], [1–4]
)

# --- Author-year markers ---
_NAME = r"[A-Z][\w'’\-\u2010\u2011]+"  # \w is Unicode (Büttner); U+2010/2011 hyphens (Okulicz‐Kozaryn)
_AUTHORS = rf"{_NAME}(?:,\s+{_NAME})*(?:,?\s+(?:&|and)\s+{_NAME})?(?:\s+et\s+al\.)?"
# Matches: (Smith, 2020), (Smith et al., 2020), (Smith & Lee, 2019; Jones 2021), (Cooper, Robinson, & Patall, 2006)
_AUTHOR_YEAR_RE = re.compile(rf"\(({_AUTHORS},\s*\d{{4}}[a-z]?(?:;\s*{_AUTHORS},?\s*\d{{4}}[a-z]?)*)\)")

# Narrative: Smith (2020), Cooper, Robinson, and Patall (2006), Smith and colleagues (2020)
_NARRATIVE_RE = re.compile(
    rf"({_NAME}(?:,\s+{_NAME})*(?:,?\s+(?:and|&)\s+{_NAME})?"
    r"(?:\s+et\s+al\.|\s+and\s+(?:colleagues|co-?workers|co-?authors))?)\s+\((\d{4}[a-z]?)\)"
)


def _lookup(names: str, year: str, ay_map: dict[tuple[str, str], str], first_only: bool = False) -> str | None:
    """Try each capitalised name in order: "However, Jacobson et al." should find Jacobson.
    In parentheses the first name is the first author, so later names are not tried."""
    from ..util.normalize import extract_surnames
    for name in re.findall(_NAME, names)[: 1 if first_only else None]:
        key = extract_surnames([name])
        if key and (rid := ay_map.get((key[0], year)) or ay_map.get((key[0], year[:4]))):
            return rid
    return None


_SUFFIX_RE = re.compile(r"\((\d{4}[a-z])\)")


def _expand_range(s: str) -> list[int]:
    """Expand "1-4" or "1,2,5" into [1,2,3,4] or [1,2,5]."""
    nums: list[int] = []
    for part in re.split(r"[,;\s]+", s.strip()):
        if re.search(r"[-–]", part):
            lo, hi = re.split(r"[-–]", part)
            try:
                nums.extend(range(int(lo.strip()), int(hi.strip()) + 1))
            except ValueError:
                pass
        else:
            try:
                nums.append(int(part.strip()))
            except ValueError:
                pass
    return nums


def _build_number_map(refs: list[ParsedReference]) -> dict[int, str]:
    """Map numeric marker index → ref_id."""
    # Try to detect if refs are numbered by their position in text
    m: dict[int, str] = {}
    for i, ref in enumerate(refs, 1):
        m[i] = ref.ref_id
    return m


def _build_author_year_map(refs: list[ParsedReference]) -> dict[tuple[str, str], str]:
    """Map (lowercase_first_surname, year_str) → ref_id."""
    m: dict[tuple[str, str], str] = {}
    for ref in refs:
        if not ref.authors or ref.year is None:
            continue
        from ..util.normalize import extract_surnames
        surnames = extract_surnames(ref.authors)
        if not surnames:
            continue
        key = (surnames[0], str(ref.year))
        m.setdefault(key, ref.ref_id)
        if suffix := _SUFFIX_RE.search(ref.raw):  # 2020a and 2020b are different papers
            m[(surnames[0], suffix.group(1))] = ref.ref_id
    return m


def _sentence_containing(text: str, pos: int, sentences: list[tuple[int, int]]) -> tuple[int, int] | None:
    for start, end in sentences:
        if start <= pos < end:
            return start, end
    return None


def _get_sentences(text: str) -> list[tuple[int, int]]:
    """Split text into sentence spans using pysbd."""
    try:
        import pysbd
        seg = pysbd.Segmenter(language="en", clean=False, char_span=True)
        return [(s.start, s.end) for s in seg.segment(text)]
    except Exception:
        # Fallback: split on ". "
        spans: list[tuple[int, int]] = []
        start = 0
        for m in re.finditer(r"(?<=[.!?])\s+(?=[A-Z])", text):
            spans.append((start, m.start() + 1))
            start = m.end()
        spans.append((start, len(text)))
        return spans


def link_claims(
    body: str,
    refs: list[ParsedReference],
) -> tuple[list[ClaimSpan], list[str]]:
    """
    Returns (claim_spans, uncited_ref_ids).
    claim_spans: each sentence that cites at least one reference.
    uncited_ref_ids: ref_ids never cited in the body.
    """
    sentences = _get_sentences(body)
    num_map = _build_number_map(refs)
    ay_map = _build_author_year_map(refs)

    cited_refs: set[str] = set()
    claim_spans: list[ClaimSpan] = []
    claim_id = 0

    for sent_start, sent_end in sentences:
        sent = body[sent_start:sent_end]
        ref_ids_in_sent: list[str] = []

        # Numeric markers
        for m in _NUMERIC_RE.finditer(sent):
            for num in _expand_range(m.group(1)):
                rid = num_map.get(num)
                if rid and rid not in ref_ids_in_sent:
                    ref_ids_in_sent.append(rid)

        # Parenthetical author-year
        for m in _AUTHOR_YEAR_RE.finditer(sent):
            inner = m.group(1)
            # Parse individual citations separated by ;
            for cite in re.split(r";", inner):
                cite = cite.strip()
                yr_m = re.search(r",?\s*(\d{4}[a-z]?)$", cite)
                if yr_m:
                    rid = _lookup(cite[: yr_m.start()], yr_m.group(1), ay_map, first_only=True)
                    if rid and rid not in ref_ids_in_sent:
                        ref_ids_in_sent.append(rid)

        # Narrative author-year
        for m in _NARRATIVE_RE.finditer(sent):
            rid = _lookup(m.group(1), m.group(2), ay_map)
            if rid and rid not in ref_ids_in_sent:
                ref_ids_in_sent.append(rid)

        if ref_ids_in_sent:
            claim_id += 1
            claim_spans.append(ClaimSpan(
                claim_id=f"C{claim_id}",
                text=sent.strip(),
                start=sent_start,
                end=sent_end,
                ref_ids=ref_ids_in_sent,
                link_method="numeric" if _NUMERIC_RE.search(sent) else "author_year",
            ))
            cited_refs.update(ref_ids_in_sent)

    all_ref_ids = {r.ref_id for r in refs}
    uncited = sorted(all_ref_ids - cited_refs)
    return claim_spans, uncited


async def link_claims_llm_fallback(
    ambiguous: list[tuple[str, str, list[ParsedReference]]],
) -> dict[str, str]:
    """
    For ambiguous author-year citations, use the LLM to pick the right ref.
    Returns {citation_text: ref_id}.
    """
    # Minimal implementation: return empty (LLM fallback not needed for Phase 2)
    return {}
