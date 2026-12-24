"""Public copy must not promise a quote for every verdict: source verdicts and 'no access' have none."""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
FILES = [ROOT / "README.md", ROOT / "SUBMISSION.md", *(ROOT / "frontend" / "app").rglob("*.tsx")]
OVERCLAIM = re.compile(r"every verdict (?:comes with|is backed by|has) (?:the |a )?(?:quote|evidence)|evidence for every (?:verdict|mark)", re.I)


@pytest.mark.parametrize("path", FILES, ids=lambda p: p.name)
def test_no_quote_for_every_verdict_claim(path):
    assert not OVERCLAIM.search(path.read_text(encoding="utf-8"))
