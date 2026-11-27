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


def extract_surnames(names: list[str]) -> list[str]:
    """Extract the last token (surname) from each name, lowercased."""
    out = []
    for n in names:
        n = n.strip()
        if not n:
            continue
        # "Smith, John" or "Smith J" or "John Smith"
        if "," in n:
            out.append(n.split(",")[0].strip().lower())
        else:
            parts = n.split()
            out.append(parts[-1].lower() if parts else n.lower())
    return out


def norm_authors(authors: list[str]) -> list[str]:
    """Return normalized surname list."""
    return [s for s in extract_surnames(authors) if s]
