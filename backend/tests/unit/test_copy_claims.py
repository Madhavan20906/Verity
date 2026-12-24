"""Public copy must not promise a quote for every verdict: source verdicts and 'no access' have none."""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
FILES = [ROOT / "README.md", ROOT / "SUBMISSION.md", *(ROOT / "frontend" / "app").rglob("*.tsx")]
OVERCLAIM = re.compile(
    r"every (?:support )?verdict (?:comes with|is backed by|has) (?:the |a )?(?:quote|evidence)|evidence for every (?:verdict|mark)", re.I
)
LINE = "Every Supported, Partly supported or Contradicted verdict comes with the quote behind it."


@pytest.mark.parametrize("path", FILES, ids=lambda p: p.name)
def test_no_quote_for_every_verdict_claim(path):
    assert not OVERCLAIM.search(path.read_text(encoding="utf-8"))


def test_the_quote_line_names_the_verdicts_that_have_quotes():
    home = (ROOT / "frontend" / "app" / "(site)" / "page.tsx").read_text(encoding="utf-8")
    meta = (ROOT / "frontend" / "app" / "layout.tsx").read_text(encoding="utf-8")
    assert LINE in home and LINE in meta


def test_render_and_the_code_default_use_the_same_model_order():
    from app.config import Settings

    default = Settings.model_fields["gemini_model"].default
    assert default.split(",")[0] == "gemini-3.5-flash-lite"
    assert f"value: {default}" in (ROOT / "render.yaml").read_text(encoding="utf-8")
