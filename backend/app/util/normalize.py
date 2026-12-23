"""Text normalization helpers used across the pipeline."""
import re
import unicodedata

_SMART_QUOTES = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-"})
_WS_RE = re.compile(r"\s+")


def nfkc(text: str) -> str:
    return unicodedata.normalize("NFKC", text).translate(_SMART_QUOTES)


def collapse_ws(text: str) -> str:
    return _WS_RE.sub(" ", text).strip()


def norm_text(text: str) -> str:
    """NFKC + smart-quote fix + collapse whitespace."""
    return collapse_ws(nfkc(text))


def norm_for_match(text: str) -> str:
    """Lowercase + strip punctuation for fuzzy matching."""
    t = norm_text(text).lower()
    t = re.sub(r"[^\w\s]", " ", t)
    return collapse_ws(t)


_INITIALS_RE = re.compile(r"^(?:[A-Z]\.?-?){1,3}$")


def extract_surnames(names: list[str]) -> list[str]:
    """Surname key per name: last word of the surname, lowercased, accents stripped.
    "Smith, John", "Smith J", "John Smith" -> "smith"; "van Beers, J" and "Joyce van Beers" -> "beers"."""
    out = []
    for n in names:
        n = n.strip()
        if not n:
            continue
        if "," in n:
            surname = n.split(",")[0]
        else:
            parts = n.split()
            words = [p for p in parts if not _INITIALS_RE.match(p)] or parts
            surname = words[-1]
        words = surname.split()
        if not words:
            continue
        key = unicodedata.normalize("NFKD", words[-1]).encode("ascii", "ignore").decode().lower()
        key = re.sub(r"[^a-z0-9]", "", key)  # hyphens vary: "Okulicz‐Kozaryn" (U+2010) vs "Okulicz-Kozaryn"
        out.append(key or words[-1].lower())
    return out


def norm_authors(authors: list[str]) -> list[str]:
    """Return normalized surname list."""
    return [s for s in extract_surnames(authors) if s and s not in ("al", "etal")]  # "et al." is not an author
