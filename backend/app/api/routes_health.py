from fastapi import APIRouter

from ..config import get_settings

router = APIRouter()


@router.get("/health")
async def health():
    settings = get_settings()
    return {
        "status": "ok",
        "version": "0.1.0",
        "model": settings.gemini_model,
        "models_loaded": False,  # updated to True after Phase 2 model load
        "sources": {
            "crossref": "unknown",
            "openalex": "unknown",
            "semantic_scholar": "unknown",
            "unpaywall": "unknown",
        },
    }
