"""
Claim linking: map in-text citation markers to reference entries and claim spans (§7.4).
Handles: numeric [3], [1-4], [2,5]; author-year (Smith, 2020), (see Smith et al., 2020, p. 4); MLA (Smith 45).
"""
from __future__ import annotations

import re

import structlog

from ..models.schemas import ClaimSpan, ParsedReference

log = structlog.get_logger()

# --- Numeric markers ---
_NUMERIC_RE = re.compile(
    r"\[(\d+(?:[,\s\-–]+\d+)*)(?:,\s*pp?\.[^\[\]]*)?\]"   # [3], [1,2], [1-4], [1–4], [3, p. 12]
)

# --- Author-year markers ---
_NAME = r"[A-Z][\w'’\-\u2010\u2011]+"  # \w is Unicode (Büttner); U+2010/2011 hyphens (Okulicz‐Kozaryn)
# Any bracket holding a number; _parenthetical_refs decides whether it is a citation.
_PAREN_RE = re.compile(r"\(([^()]*\d[^()]*)\)")
_YEAR_RE = re.compile(r"\b(\d{4}[a-z]?)\b")
_LOCATOR_RE = re.compile(r",?\s*\b(?:pp?|paras?|ch|chap|sec|vol|fig|table)\.?\s*\d.*$", re.I)  # ", p. 45"
_SIGNAL_RE = re.compile(r"^(?:(?:see|also|cf|e\.g|i\.e|for example|for instance)\b\.?,?\s*)+", re.I)
_MLA_RE = re.compile(r"^(.+?)\s+\d{1,4}(?:\s*[-–]\s*\d{1,4})?$")  # (Smith 45), (Smith and Lee 45-47)

# Narrative: Smith (2020), Cooper, Robinson, and Patall (2006), Smith and colleagues (2020)
_NARRATIVE_RE = re.compile(
    rf"({_NAME}(?:,\s+{_NAME})*(?:,?\s+(?:and|&)\s+{_NAME})?"
    r"(?:\s+et\s+al\.|\s+and\s+(?:colleagues|co-?workers|co-?authors))?)\s+\((\d{4}[a-z]?(?:,[^()]*)?)\)"
)


def _find(key: str, year: str, ay_map: dict[tuple[str, str], str]) -> str | None:
    return ay_map.get((key, year)) or ay_map.get((key, year[:4]))


def _lookup(names: str, year: str, ay_map: dict[tuple[str, str], str]) -> str | None:
    """Try each capitalised name in order: "However, Jacobson et al." should find Jacobson."""
    from ..util.normalize import extract_surnames
    for name in re.findall(_NAME, names):
        key = extract_surnames([re.sub(r"['’]s$", "", name)])
        if key and (rid := _find(key[0], year, ay_map)):
            return rid
    return None


def _lead_surname(names: str) -> str | None:
    """Key of the first author only: later names are never tried, so "Lee & Smith" can't link to Smith.
    "van der Berg" -> "berg", "World Health Organization" -> "organization", as in the reference map."""
    from ..util.normalize import extract_surnames
    lead = re.split(r",|&|\band\b|\bet\s+al\b", names.strip(), maxsplit=1)[0].strip()
    key = extract_surnames([lead]) if re.search(r"[^\W\d_]", lead) else []
    return key[0] if key else None


def _parenthetical_refs(inner: str, ay_map: dict[tuple[str, str], str], refs: list[ParsedReference]) -> list[str]:
    """Reference ids cited in one bracket. A bracket that names no listed author ("(n = 2020)") gives none."""
    from ..util.normalize import extract_surnames
    found: list[str] = []
    for piece in inner.split(";"):
        cite = _LOCATOR_RE.sub("", _SIGNAL_RE.sub("", piece.strip()))
        years = list(_YEAR_RE.finditer(cite))
        if years and (key := _lead_surname(cite[: years[0].start()])):
            hits = [rid for y in years if (rid := _find(key, y.group(1), ay_map))]
            found.extend(hits)
            if hits:
                continue
        # MLA has no year, so link only when exactly one listed reference has that first author.
        if (m := _MLA_RE.match(cite)) and not _YEAR_RE.search(m.group(1)) and (key := _lead_surname(m.group(1))):
            same = [r.ref_id for r in refs if r.authors and extract_surnames(r.authors)[:1] == [key]]
            if len(same) == 1 and not years:
                found.extend(same)
    return found


_JOINERS = r"(?:[\s,;:]|\b(?:but|and|while|whereas|although|though|however|yet|so|also)\b)+"
_LEAD_JOIN = re.compile(rf"^{_JOINERS}", re.I)
_TRAIL_JOIN = re.compile(rf"{_JOINERS}$", re.I)


def claim_part(claim: str, ref: ParsedReference) -> str | None:
    """The part of a multi-citation sentence that belongs to `ref`, or None to judge the whole sentence.
    "X is true (A, 2019), but Y is true (B, 2006)": A's part is "X is true", B's is "Y is true" (text since
    the previous citation). Narrative "A (2019) found X, while B (2006) found Y": the part follows the name.
    Mixed styles, a source cited twice, or a part under four words: None."""
    mine_map = _build_author_year_map([ref])
    markers: list[tuple[int, int, str, bool]] = []  # start, end, kind, is_this_ref
    for m in _PAREN_RE.finditer(claim):
        pieces = [_LOCATOR_RE.sub("", _SIGNAL_RE.sub("", p.strip())) for p in m.group(1).split(";")]
        if any((ys := list(_YEAR_RE.finditer(p))) and _lead_surname(p[: ys[0].start()]) for p in pieces):
            markers.append((m.start(), m.end(), "paren", bool(_parenthetical_refs(m.group(1), mine_map, [ref]))))
    for m in _NARRATIVE_RE.finditer(claim):
        years = _YEAR_RE.finditer(_LOCATOR_RE.sub("", m.group(2)))
        markers.append((m.start(), m.end(), "narrative", any(_lookup(m.group(1), y.group(1), mine_map) for y in years)))
    markers.sort()
    mine = [i for i, mk in enumerate(markers) if mk[3]]
    if len(markers) < 2 or len(mine) != 1 or len({mk[2] for mk in markers}) != 1:
        return None
    i = mine[0]
    if markers[i][2] == "paren":
        part = claim[markers[i - 1][1] if i else 0: markers[i][0]]
    else:
        part = claim[markers[i][1]: markers[i + 1][0] if i + 1 < len(markers) else len(claim)]
    part = _TRAIL_JOIN.sub("", _LEAD_JOIN.sub("", part)).strip(" ,;:")
    return part if len(part.split()) >= 4 else None


def unlisted_citations(body: str, refs: list[ParsedReference]) -> list[str]:
    """In-text citations that match no listed reference: "(Smith, 2020)" with no Smith 2020 in the list,
    "Lee et al. (2019)", or "[7]" in a six-item list. A single-name narrative "Smith (2020)" is left out:
    "January (2020)" looks the same."""
    ay_map = _build_author_year_map(refs)
    out: list[str] = []
    for m in _PAREN_RE.finditer(body):
        for piece in m.group(1).split(";"):
            cite = _LOCATOR_RE.sub("", _SIGNAL_RE.sub("", piece.strip())).strip()
            years = list(_YEAR_RE.finditer(cite))
            if not years or not re.match(_NAME, cite) or not (key := _lead_surname(cite[: years[0].start()])):
                continue
            if not any(_find(key, y.group(1), ay_map) for y in years):
                out.append(f"({cite})")
    for m in _NARRATIVE_RE.finditer(body):
        names = m.group(1)
        if re.search(r"et\s+al\.|\band\b|&", names) and not any(
            _lookup(names, y.group(1), ay_map) for y in _YEAR_RE.finditer(_LOCATOR_RE.sub("", m.group(2)))
        ):
            out.append(f"{names} ({m.group(2)})")
    for m in _NUMERIC_RE.finditer(body):
        nums = [n for part in re.split(r"[,;\s]+", m.group(1)) if (n := part.split("-")[0].split("–")[0]).isdigit()]
        if any(int(n) > len(refs) for n in nums):
            out.append(m.group(0))
    return list(dict.fromkeys(out))


_SUFFIX_RE = re.compile(r"\((\d{4}[a-z])\)")


def _expand_range(s: str, max_n: int) -> list[int]:
    """Expand "1-4" or "1,2,5" into [1,2,3,4] or [1,2,5]; ranges stop at max_n, the highest reference number."""
    nums: list[int] = []
    for part in re.split(r"[,;\s]+", s.strip()):
        if re.search(r"[-–]", part):
            lo, hi = re.split(r"[-–]", part)
            try:
                nums.extend(range(int(lo.strip()), min(int(hi.strip()), max_n) + 1))  # "[1-20000000]" must not exhaust memory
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


_FOLLOW_ON = re.compile(
    r"^\s*(?:They|He|She|The authors|The researchers|The study|The review|The meta-analysis|"
    r"(?:Their|His|Her|Its) (?:results?|findings?|analysis|data|study|review))\b"
)
_HAS_CITATION = re.compile(r"\[\d|\(\D*\d{4}|\b(?:19|20)\d{2}[a-z]?\)")


def _follow_on_end(body: str, sentences: list[tuple[int, int]], i: int, limit: int = 2) -> int:
    """'Cooper et al. (2006) reviewed 60 studies. They found that homework helps.' The finding is in the
    second sentence, so a claim runs on through up to `limit` sentences that start with They / The authors…,
    stopping at a paragraph break or at the next sentence with its own citation."""
    end = sentences[i][1]
    for start, stop in sentences[i + 1: i + 1 + limit]:
        nxt = body[start:stop]
        if "\n\n" in body[end:start] or "\n\n" in nxt.strip() or not _FOLLOW_ON.match(nxt) or _HAS_CITATION.search(nxt):
            break
        end = start + len(nxt.rstrip())
    return end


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

    for i, (sent_start, sent_end) in enumerate(sentences):
        sent = body[sent_start:sent_end]
        ref_ids_in_sent: list[str] = []

        # Numeric markers
        for m in _NUMERIC_RE.finditer(re.sub(r"(\d)\]\s*[-–]\s*\[(\d)", r"\1-\2", sent)):  # IEEE "[1]–[3]"
            for num in _expand_range(m.group(1), max(num_map, default=0)):
                rid = num_map.get(num)
                if rid and rid not in ref_ids_in_sent:
                    ref_ids_in_sent.append(rid)

        # Parenthetical author-year
        for m in _PAREN_RE.finditer(sent):
            for rid in _parenthetical_refs(m.group(1), ay_map, refs):
                if rid not in ref_ids_in_sent:
                    ref_ids_in_sent.append(rid)

        # Narrative author-year
        for m in _NARRATIVE_RE.finditer(sent):
            for y in _YEAR_RE.finditer(_LOCATOR_RE.sub("", m.group(2))):
                rid = _lookup(m.group(1), y.group(1), ay_map)
                if rid and rid not in ref_ids_in_sent:
                    ref_ids_in_sent.append(rid)

        if ref_ids_in_sent:
            claim_id += 1
            end = _follow_on_end(body, sentences, i)
            claim_spans.append(ClaimSpan(
                claim_id=f"C{claim_id}",
                text=" ".join(body[sent_start:end].split()),
                start=sent_start,
                end=end,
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
