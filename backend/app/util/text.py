"""DOI extraction and other text utilities."""
import hashlib
import re

DOI_RE = re.compile(r"10\.\d{4,9}/[^\s\"<>]+")


def extract_doi(raw: str) -> str | None:
    m = DOI_RE.search(raw)
    if not m:
        return None
    doi = m.group().rstrip(".,;>")
    # Trailing ")" belongs to the DOI only when it closes a "(" inside it, e.g. 10.1044/1092-4388(2003/055).
    while doi.endswith(")") and doi.count(")") > doi.count("("):
        doi = doi[:-1].rstrip(".,;>")
    return doi


def cache_key(host: str, path: str, params: dict) -> str:
    blob = f"{host}|{path}|{sorted(params.items())}"
    return hashlib.sha256(blob.encode()).hexdigest()


def rebuild_abstract(inverted_index: dict) -> str:
    """Rebuild abstract text from OpenAlex abstract_inverted_index."""
    if not inverted_index:
        return ""
    # inverted_index: {word: [position, ...]}
    pos_word: list[tuple[int, str]] = []
    for word, positions in inverted_index.items():
        for pos in positions:
            pos_word.append((pos, word))
    pos_word.sort()
    return " ".join(w for _, w in pos_word)


def strip_jats(text: str) -> str:
    """Remove JATS XML tags from Crossref abstracts."""
    return re.sub(r"<[^>]+>", "", text).strip()
