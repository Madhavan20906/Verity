"""
Run each sample essay through the real pipeline and save its event stream and final report
to backend/samples/recorded/sample{n}.json. The API replays these so the hosted demo's samples
are instant and never depend on free-tier quotas. Pasted essays always run live.
Usage (from backend/): python scripts/record_samples.py [n ...]
"""
from __future__ import annotations

import asyncio
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

OUT = Path(__file__).resolve().parent.parent / "samples" / "recorded"


async def _record(n: int) -> None:
    from app.api.routes_jobs import _SAMPLES, _SAMPLES_DIR, _new_job
    from app.config import get_settings
    from app.pipeline.orchestrator import run_pipeline
    from app.store.db import get_events_since, get_job, upsert_job

    sample = next(s for s in _SAMPLES if s["n"] == n)
    text = (_SAMPLES_DIR / str(sample["file"])).read_text(encoding="utf-8")
    job = _new_job("teacher")
    await upsert_job(job.job_id, job.model_dump())
    await run_pipeline(job.job_id, raw_text=text)

    final = await get_job(job.job_id)
    events = await get_events_since(job.job_id, 0)
    assert final and final["status"] == "completed", f"sample {n} did not complete"
    assert events[-1]["type"] == "job.completed"
    # A saved run is replayed to every visitor, so one made while an index or Gemini was failing is refused.
    # Semantic Scholar alone is allowed: without an API key it throttles most uncached searches.
    bad = [s for s in final.get("degraded_sources") or [] if s != "Semantic Scholar"]
    assert not bad, f"sample {n}: {bad} failed during the run; not saved"
    # Whether the NLI model actually scored a passage (it can fail to load on a low-memory machine).
    nli_used = any((sup.get("evidence") or {}).get("nli") for r in final["results"] for sup in r["support"])
    OUT.mkdir(exist_ok=True)
    (OUT / f"sample{n}.json").write_text(json.dumps({
        "recorded_at": datetime.now(UTC).date().isoformat(),
        "local_models": get_settings().local_models,
        "nli_used": nli_used,
        "events": [{"type": e["type"], "data": e["data"]} for e in events],
        "job": {k: final[k] for k in ("words", "pages", "summary", "results", "degraded_sources", "text", "uncited", "unlisted") if k in final},
    }, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"sample {n}: nli_used={nli_used} {json.dumps(final['summary'])}")


async def _run() -> None:
    from app.api.routes_jobs import _SAMPLES
    from app.config import get_settings
    from app.store.db import get_db, init_db

    await init_db(get_settings().database_url)
    for n in [int(a) for a in sys.argv[1:]] or [s["n"] for s in _SAMPLES]:
        await _record(n)
    await (await get_db()).close()  # the open aiosqlite thread otherwise keeps the process alive


if __name__ == "__main__":
    asyncio.run(_run())
