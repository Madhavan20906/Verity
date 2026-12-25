"""Match scoring and verdict decision logic (§7.5)."""
from __future__ import annotations

import re

from rapidfuzz.fuzz import partial_ratio, token_set_ratio, token_sort_ratio

from ...models.schemas import ParsedReference, SourceMatch
from ...models.verdicts import SourceVerdict
from ...util.normalize import norm_authors, norm_for_match

_JOURNAL_TYPES = {"journal", "conference", "preprint"}

# Thresholds — tuned on dev split in Phase 3; initial values in DECISIONS.md
_VERIFIED_THRESHOLD = 0.85
_MISMATCH_THRESHOLD = 0.60
_SAME_TITLE = 0.90


def _title_sim(a: str | None, b: str | None) -> float:
    if not a or not b:
        return 0.0
    return token_set_ratio(norm_for_match(a), norm_for_match(b)) / 100.0


def _title_differs(written: str, found: str) -> bool:
    """Stricter than _title_sim: a shortened title ("Vaccination and autism") must not pass as the full one.
    A subtitle after a colon is often dropped by the citer or by the index, so main titles also count."""
    ws = {norm_for_match(t) for t in (written, written.split(":")[0])}
    fs = {norm_for_match(t) for t in (found, found.split(":")[0])}
    nw, nf = (sorted(w for w in norm_for_match(t).split() if w.isdigit()) for t in (written, found))
    if nw and nf and nw != nf:
        return True  # "5 years" vs "10 years", even in a subtitle
    return not any(token_sort_ratio(w, f) >= 85 and _same_sense(w, f) for w in ws for f in fs)


_NEGATIONS = {"not", "no", "never", "without", "non", "nor"}


def _same_sense(a: str, b: str) -> bool:
    """"Vaccines are associated" vs "are not associated", or "5 years" vs "10 years", score high on fuzzy
    ratios but say something else."""
    ta, tb = a.split(), b.split()
    return ({w for w in ta if w in _NEGATIONS} == {w for w in tb if w in _NEGATIONS}
            and sorted(w for w in ta if w.isdigit()) == sorted(w for w in tb if w.isdigit()))


_GROUP_WORDS = {"collaboration", "consortium", "group", "organization", "organisation", "network", "committee",
                "investigators", "initiative", "association", "society", "institute", "council", "agency"}


def _group_vs_people(ref: ParsedReference, match: SourceMatch) -> bool:
    """"Open Science Collaboration" is cited as one author, but OpenAlex lists its members by name. The two can't
    be compared, so that is not a wrong author, but only when the full titles match: a group author must never let
    a different paper through ("WHO. Ten threats to global health" vs "Ten threats…: Antimicrobial resistance").
    Two group names are still compared as usual."""
    def is_group(name: str) -> bool:
        return "," not in name and len(name.split()) >= 2 and bool(_GROUP_WORDS & set(norm_for_match(name).split()))
    written, found = ref.authors, match.authors
    return (len(written) == 1 and is_group(written[0]) and bool(found) and not any(is_group(n) for n in found)
            and bool(ref.title and match.title) and norm_for_match(ref.title or "") == norm_for_match(match.title or ""))


def _author_sim(written: list[str], found: list[str], skip: bool = False) -> float:
    ws = norm_authors(written)
    fs = norm_authors(found)
    if not ws or skip:
        return 0.5  # no info — neutral
    # First author weighted ×2
    set(ws) & set(fs)
    weighted = sum(2 if i == 0 and ws[0] in fs else 1 for i, s in enumerate(ws) if s in fs)
    total_weight = len(ws) + 1  # +1 for first-author bonus slot
    return min(1.0, weighted / total_weight)


def _year_sim(a: int | None, b: int | None) -> float:
    if a is None or b is None:
        return 0.5
    delta = abs(a - b)
    if delta == 0:
        return 1.0
    if delta == 1:
        return 0.5
    return 0.0


# Conference short names and how indexes spell them out. EMNLP comes before ACL: EMNLP is published by the ACL.
_VENUE_ALIASES = [
    ("neurips", r"\b(?:neurips|nips)\b|neural information processing systems"),
    ("icml", r"\bicml\b|international conference on machine learning"),
    ("iclr", r"\biclr\b|international conference on learning representations"),
    ("cvpr", r"\bcvpr\b|computer vision and pattern recognition"),
    ("emnlp", r"\bemnlp\b|empirical methods in natural language processing"),
    ("acl", r"\bacl\b|annual meeting of the association for computational linguistics"),
    ("aaai", r"\baaai\b"),
]


def _venue_key(venue: str) -> str | None:
    text = norm_for_match(venue)
    return next((key for key, pattern in _VENUE_ALIASES if re.search(pattern, text)), None)


def _venue_sim(a: str | None, b: str | None) -> float:
    if not a or not b:
        return 0.5
    if (ka := _venue_key(a)) and (kb := _venue_key(b)):
        return 1.0 if ka == kb else 0.0
    if _abbreviates(a, b) or _abbreviates(b, a):
        return 1.0
    return token_set_ratio(norm_for_match(a), norm_for_match(b)) / 100.0


_SMALL_WORDS = {"of", "the", "and", "in", "for", "on", "a", "an", "de", "la", "und", "der"}


def _abbreviates(short: str, full: str) -> bool:
    """"N Engl J Med", "Proc. Natl. Acad. Sci. U.S.A." and "PNAS" are the full journal names, shortened."""
    full_words = [w for w in norm_for_match(full).split() if w not in _SMALL_WORDS]
    text = re.sub(r"\s+u\s?s\s?a?$", "", norm_for_match(short))
    words = [w for w in text.split() if w not in _SMALL_WORDS]
    if len(words) == 1 and len(full_words) >= 3:
        return words[0] == "".join(w[0] for w in full_words)
    return len(words) == len(full_words) and all(_shortens(w, f) for w, f in zip(words, full_words, strict=True))


def _shortens(word: str, full: str) -> bool:
    """Same first letter, and the other letters appear in order: "natl" in "national"."""
    if word[0] != full[0]:
        return False
    letters = iter(full)
    return all(c in letters for c in word)


def compute_score(ref: ParsedReference, candidate: SourceMatch) -> float:
    ts = _title_sim(ref.title, candidate.title)
    au = _author_sim(ref.authors, candidate.authors, _group_vs_people(ref, candidate))
    yr = _year_sim(ref.year, candidate.year)
    ve = _venue_sim(ref.venue, candidate.venue)
    return 0.55 * ts + 0.20 * au + 0.15 * yr + 0.10 * ve


def compute_field_diffs(ref: ParsedReference, match: SourceMatch) -> dict[str, tuple[str | None, str | None]]:
    """Every field that differs. Any entry here makes the verdict METADATA_MISMATCH, never VERIFIED."""
    diffs: dict[str, tuple[str | None, str | None]] = {}
    if ref.title and match.title and _title_differs(ref.title, match.title):
        diffs["title"] = (ref.title, match.title)
    if ref.year and match.year and ref.year != match.year:
        diffs["year"] = (str(ref.year), str(match.year))
    if ref.venue and match.venue and _venue_sim(ref.venue, match.venue) < 0.70:
        diffs["venue"] = (ref.venue, match.venue)
    if ref.authors and match.authors and not _group_vs_people(ref, match):
        ws = norm_authors(ref.authors)
        fs = norm_authors(match.authors)
        if ws and ws[0] not in fs:
            diffs["first_author"] = (ref.authors[0], match.authors[0] if match.authors else None)
        elif any(s not in fs for s in ws[1:]):
            diffs["authors"] = (", ".join(ref.authors), ", ".join(match.authors))
    if ref.doi and match.doi and _doi_key(ref.doi) != _doi_key(match.doi):
        diffs["doi"] = (ref.doi, match.doi)
    if _off_by_one_year(ref, match) and not {"title", "first_author", "authors"} & diffs.keys():
        del diffs["year"]  # online-first vs print year: reported by year_note, not flagged
    return diffs


def _off_by_one_year(ref: ParsedReference, match: SourceMatch) -> bool:
    return bool(ref.title and ref.authors and ref.year and match.year and abs(ref.year - match.year) == 1)


def year_note(ref: ParsedReference, match: SourceMatch) -> str | None:
    """A one-year gap on the right title and authors is usually online-first vs print: say so, don't flag it."""
    if _off_by_one_year(ref, match) and "year" not in match.field_diffs:
        return f"Indexed as {match.year}; the reference says {ref.year}. One year apart is usually the online and print dates."
    return None


def same_paper(ref: ParsedReference, match: SourceMatch) -> bool:
    """The match is the paper the reference names, even if a detail such as the year is wrong."""
    return not ref.title or not _title_differs(ref.title, match.title)


def _doi_key(doi: str) -> str:
    return doi.lower().strip().removeprefix("https://doi.org/").removeprefix("doi:").strip()


def _has_material_diff(ref: ParsedReference, match: SourceMatch) -> bool:
    return bool(compute_field_diffs(ref, match))


def pick_best(
    ref: ParsedReference,
    candidates: list[SourceMatch],
) -> tuple[SourceMatch | None, SourceVerdict, str | None]:
    """
    Returns (best_match, verdict, note).
    note may carry a "Did you mean…?" or "DOI points to a different paper" message.
    """
    if not candidates:
        verdict = SourceVerdict.UNVERIFIABLE_TYPE if ref.ref_type not in _JOURNAL_TYPES else SourceVerdict.NOT_FOUND
        return None, verdict, None

    scored = [(c, compute_score(ref, c)) for c in candidates]
    scored.sort(key=lambda x: x[1], reverse=True)
    best, score = scored[0]

    best.score = score
    best.field_diffs = compute_field_diffs(ref, best)

    if score >= _VERIFIED_THRESHOLD:
        if _has_material_diff(ref, best):
            return best, SourceVerdict.METADATA_MISMATCH, None
        return best, SourceVerdict.VERIFIED, year_note(ref, best)

    if score >= _MISMATCH_THRESHOLD:
        far_year = bool(ref.year and best.year and abs(ref.year - best.year) > 1)
        if "first_author" in best.field_diffs and (far_year or _title_sim(ref.title, best.title) < _SAME_TITLE):
            # A miscitation usually gets one thing wrong. A different lead author plus a different title or year
            # is another paper on the same topic (token_set_ratio scores a short title inside a longer one as 1.0).
            verdict = SourceVerdict.NOT_FOUND if ref.ref_type in _JOURNAL_TYPES else SourceVerdict.UNVERIFIABLE_TYPE
            return None, verdict, f"Closest indexed record: {best.title!r} ({best.year})."
        if ref.ref_type not in _JOURNAL_TYPES:
            # Books/reports are patchily indexed: a near miss is more likely a different record than a wrong citation.
            return None, SourceVerdict.UNVERIFIABLE_TYPE, f"Closest indexed record: {best.title!r} ({best.year})."
        note = f"Did you mean: {best.title!r} ({best.year})?"
        return best, SourceVerdict.METADATA_MISMATCH, note

    # score < 0.60
    if ref.ref_type in _JOURNAL_TYPES:
        return None, SourceVerdict.NOT_FOUND, None
    return None, SourceVerdict.UNVERIFIABLE_TYPE, None


def doi_belongs_elsewhere(ref: ParsedReference, doi_match: SourceMatch) -> str | None:
    """A real DOI pasted onto an invented paper is a common chatbot error. Returns a note when the DOI's paper
    is not the one the reference describes, so the caller searches by title instead of judging the wrong paper."""
    if ref.title:
        diffs = compute_field_diffs(ref, doi_match)
        wrong = _title_sim(ref.title, doi_match.title) < _MISMATCH_THRESHOLD or {"title", "first_author"} <= diffs.keys()
    else:  # no parsed title (Gemini down): the DOI's title must at least appear in what was written
        wrong = not doi_match.title or partial_ratio(norm_for_match(doi_match.title), norm_for_match(ref.raw)) < 85
    if not wrong:
        return None
    return f"This DOI belongs to a different paper: {doi_match.title!r} ({doi_match.year})."


def apply_doi_verdict(
    ref: ParsedReference,
    doi_match: SourceMatch,
) -> tuple[SourceMatch, SourceVerdict, str | None]:
    """DOI resolved to the paper the reference describes (doi_belongs_elsewhere returned None)."""
    doi_match.score = _title_sim(ref.title, doi_match.title) if ref.title else 1.0
    doi_match.field_diffs = compute_field_diffs(ref, doi_match)
    if _has_material_diff(ref, doi_match):
        return doi_match, SourceVerdict.METADATA_MISMATCH, None
    return doi_match, SourceVerdict.VERIFIED, year_note(ref, doi_match)
