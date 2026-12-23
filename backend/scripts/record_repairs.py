"""Record "Read it before you cite it" results for a built-in sample, so its replay opens them without Gemini.

Usage: python scripts/record_repairs.py 4   (needs GEMINI_API_KEY and network)
"""
from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
RECORDED = Path(__file__).resolve().parent.parent / "samples" / "recorded"


async def main(n: int) -> None:
    from app.config import get_settings
    from app.store.db import get_db, init_db

    await init_db(get_settings().database_url)
    try:
        await _record(n)
    finally:
        await (await get_db()).close()


async def _record(n: int) -> None:
    from app.models.schemas import CitationResult
    from app.pipeline import repair

    job = json.loads((RECORDED / f"sample{n}.json").read_text(encoding="utf-8"))["job"]
    out = {}
    for raw in job["results"]:
        result = CitationResult.model_validate(raw)
        if repair.kind_for(result) is None:
            continue
        rep = await repair.run(result)
        print(result.ref.ref_id, rep["kind"], rep["status"], len(rep["papers"]), len(rep["rewrites"]), flush=True)
        if rep["status"] == "could_not_check":
            print(f"{result.ref.ref_id}: a service was down; not saving an outage as the demo answer")
            return
        out[result.ref.ref_id] = rep
    (RECORDED / f"sample{n}_repairs.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main(int(sys.argv[1]) if len(sys.argv) > 1 else 4))
