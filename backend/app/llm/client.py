"""Gemini client wrapper (google-genai SDK, structured JSON output)."""
from __future__ import annotations

import asyncio
import json

import structlog
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from tenacity import retry, stop_after_attempt, wait_exponential

from ..config import get_settings

log = structlog.get_logger()

_client: genai.Client | None = None


def get_client() -> genai.Client:
    global _client
    if _client is None:
        # SDK retries back off up to 60 s per call; fail fast so the model fallback chain kicks in.
        _client = genai.Client(
            api_key=get_settings().gemini_api_key,
            http_options=types.HttpOptions(retry_options=types.HttpRetryOptions(attempts=1)),
        )
    return _client


@retry(stop=stop_after_attempt(2), wait=wait_exponential(min=2, max=8), reraise=True)
async def generate_json(system: str, user: str, schema: dict | None = None) -> dict | list:
    """
    Call Gemini with temperature=0 and return parsed JSON.
    GEMINI_MODEL may list several comma-separated models: on quota (429), overload (503)
    or retired (404) errors the next one is tried. Answers are cached by prompt (temperature 0).
    """
    from ..store.cache import cache_get, cache_set

    prompt = f"{system}\n\n{user}"
    hit = await cache_get("gemini", "generate_json", {"prompt": prompt})
    if hit is not None:
        return hit["v"]

    models = [m.strip() for m in get_settings().gemini_model.split(",") if m.strip()]
    for i, model in enumerate(models):
        try:
            # Under load Gemini can hold a request open for minutes, which would stall the whole check.
            result = await asyncio.wait_for(_generate(model, prompt), get_settings().llm_timeout_seconds)
        except TimeoutError:
            log.warning("llm.timeout", model=model)
            if i < len(models) - 1:
                continue
            raise
        except genai_errors.APIError as e:
            if e.code in (404, 429, 503) and i < len(models) - 1:
                log.warning("llm.fallback", model=model, code=e.code)
                continue
            raise
        await cache_set("gemini", "generate_json", {"prompt": prompt}, {"v": result}, get_settings().llm_cache_ttl_days)
        return result
    raise RuntimeError("GEMINI_MODEL is empty")


async def _generate(model: str, prompt: str) -> dict | list:
    config = types.GenerateContentConfig(
        temperature=0,
        response_mime_type="application/json",
    )
    text = ""
    try:
        response = await get_client().aio.models.generate_content(
            model=model,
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
        log.error("llm.json_parse_error", error=str(e), response=text[:200])
        raise
    except Exception as e:
        log.error("llm.generate_error", error=str(e))
        raise
