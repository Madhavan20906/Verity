import json
from pathlib import Path

from fastapi import APIRouter

router = APIRouter()

_RESULTS_PATH = Path(__file__).parent.parent.parent / "benchmark" / "results" / "latest.json"


@router.get("/eval")
async def get_eval():
    if not _RESULTS_PATH.exists():
        return {"status": "benchmark not yet run", "results": None}
    return json.loads(_RESULTS_PATH.read_text())
