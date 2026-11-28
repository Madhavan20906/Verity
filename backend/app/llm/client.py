"""Gemini client wrapper (google-genai SDK, structured JSON output)."""
from __future__ import annotations

import json

import structlog
from google import genai
from google.genai import types
from tenacity import retry, stop_after_attempt, wait_exponential

from ..config import get_settings

log = structlog.get_logger()

_client: genai.Client | None = None


def get_client() -> genai.Client:
    global _client
    if _client is None:
        _client = genai.Client(api_key=get_settings().gemini_api_key)
    return _client


@retry(stop=stop_after_attempt(2), wait=wait_exponential(min=2, max=8), reraise=True)
async def generate_json(system: str, user: str, schema: dict | None = None) -> dict | list:
    """
    Call Gemini with temperature=0 and return parsed JSON.
    Retries once on failure then raises.
    """
    settings = get_settings()
    client = get_client()

    config = types.GenerateContentConfig(
        temperature=0,
        response_mime_type="application/json",
    )

    prompt = f"{system}\n\n{user}"

    try:
        response = await client.aio.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config=config,
        )
        text = (response.text or "").strip()
        # Strip markdown code fences if present
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        return json.loads(text)
    except json.JSONDecodeError as e:
        log.error("llm.json_parse_error", error=str(e), response=text[:200] if 'text' in dir() else "")
        raise
    except Exception as e:
        log.error("llm.generate_error", error=str(e))
        raise
