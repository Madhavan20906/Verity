"""
Section detection: find the references heading and split body from references (§7.2).
"""
from __future__ import annotations

import re

_HEADING_RE = re.compile(
    r"(?im)^\s*(?:#+\s*)?(?:\*\*)?(?:\d+\.?\s+)?"
    r"(references?|bibliography|works?\s+cited|literature\s+cited|sources?|reference\s+list)"
    r"\s*:?\s*(?:\*\*)?:?\s*$"
)

# Appendix headings that may follow the reference list — stop before them
_APPENDIX_RE = re.compile(r"(?im)^\s*appendix\b")


def find_reference_section(text: str) -> tuple[str, str]:
    """
    Returns (body, references_block).
    Uses the LAST occurrence of a references heading.
    If no heading found, returns (text, "").
    """
    matches = list(_HEADING_RE.finditer(text))
    if not matches:
        return text, ""

    last = matches[-1]
    ref_start = last.start()

    # Clip at any appendix that comes AFTER the references heading
    appendix_match = _APPENDIX_RE.search(text, ref_start + 1)
    ref_end = appendix_match.start() if appendix_match else len(text)

    body = text[:ref_start].strip()
    refs_block = text[last.end():ref_end].strip()  # without the heading, or "**References**" counts as an entry
    return body, refs_block


async def find_reference_section_llm(text: str) -> tuple[str, str]:
    """
    LLM fallback when no heading is found.
    Sends the last 3000 chars to Gemini to locate the reference block.
    """
    from ..llm.client import generate_json
    from ..llm.prompts import SECTION_FINDER_SYSTEM, SECTION_FINDER_USER

    tail = text[-3000:]
    tail_offset = max(0, len(text) - 3000)

    try:
        result = await generate_json(
            SECTION_FINDER_SYSTEM,
            SECTION_FINDER_USER.format(text_tail=tail),
        )
        char_offset = result.get("references_start_char") if isinstance(result, dict) else None
        if char_offset is not None:
            abs_offset = tail_offset + int(char_offset)
            return text[:abs_offset].strip(), text[abs_offset:].strip()
    except Exception:
        pass

    return text, ""
