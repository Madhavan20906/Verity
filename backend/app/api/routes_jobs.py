import asyncio
import json
import tempfile
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Request, UploadFile

from ..config import get_settings
from ..models.schemas import Job
from ..store.db import get_job, upsert_job
from .middleware import limiter

router = APIRouter()
settings = get_settings()


def _new_job(mode: Literal["teacher", "student"], cached: bool = False) -> Job:
    now = datetime.now(UTC)
    return Job(
        job_id=str(uuid.uuid4()),
        mode=mode,
        status="queued",
        created_at=now.isoformat(),
        expires_at=(now + timedelta(hours=settings.job_ttl_hours)).isoformat(),
        cached=cached,
    )


@router.post("/jobs")
@limiter.limit("5/minute;30/day")  # each check spends free-tier Gemini quota
async def create_job(
    request: Request,
    background_tasks: BackgroundTasks,
    mode: Literal["teacher", "student"] = Form("teacher"),
    text: str | None = Form(None),
    file: UploadFile | None = File(None),  # noqa: B008
):
    if not text and not file:
        raise HTTPException(status_code=422, detail="Provide text or a file.")
    if file and file.size and file.size > settings.max_file_size_bytes:
        raise HTTPException(status_code=413, detail="File too large (max 10 MB).")

    job = _new_job(mode)
    await upsert_job(job.job_id, job.model_dump())

    if file:
        content = await file.read()
        suffix = Path(file.filename or "essay.txt").suffix.lower()
        # Save to temp file for ingest
        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
        tmp.write(content)
        tmp.close()
        background_tasks.add_task(_run_pipeline, job.job_id, Path(tmp.name), None)
    else:
        background_tasks.add_task(_run_pipeline, job.job_id, None, text)

    return {"job_id": job.job_id}


async def _run_pipeline(job_id: str, path: Path | None, raw_text: str | None) -> None:
    from ..pipeline.orchestrator import run_pipeline
    try:
        await run_pipeline(job_id, path=path, raw_text=raw_text)
    except Exception:
        pass  # errors are stored in job record by orchestrator
    finally:
        if path and path.exists():
            try:
                path.unlink()
            except OSError:
                pass


@router.get("/jobs/{job_id}")
async def get_job_route(job_id: str):
    data = await get_job(job_id)
    if not data:
        raise HTTPException(status_code=404, detail="Job not found or expired.")
    return data


@router.delete("/jobs/{job_id}")
async def delete_job(job_id: str):
    from ..store.db import get_db
    db = await get_db()
    await db.execute("DELETE FROM jobs WHERE job_id=?", (job_id,))
    await db.execute("DELETE FROM job_events WHERE job_id=?", (job_id,))
    await db.commit()
    return {"deleted": job_id}


_SAMPLES = [
    {"n": 4, "label": "AI chatbot answer", "topic": "Do childhood vaccines cause autism?", "file": "sample4_chatbot.txt"},
    {"n": 1, "label": "Student essay (mixed issues)", "topic": "Does homework improve learning?", "file": "sample1_homework.txt"},
    {"n": 2, "label": "Clean literature review", "topic": "Metacognition in higher education", "file": "sample2_metacognition.txt"},
    {"n": 3, "label": "LLM-generated essay (fabricated refs)", "topic": "Climate change mitigation strategies", "file": "sample3_fabricated.txt"},
]

_SAMPLES_DIR = Path(__file__).parent.parent.parent / "samples"


@router.get("/samples")
async def list_samples():
    return [{"n": s["n"], "label": s["label"], "topic": s["topic"]} for s in _SAMPLES]


@router.post("/samples/{n}/submit")
@limiter.limit("10/minute;60/day")  # live re-runs spend the same Gemini quota as a check
async def submit_sample(
    n: int,
    request: Request,
    background_tasks: BackgroundTasks,
    mode: Literal["teacher", "student"] = "teacher",
    live: bool = False,
):
    sample = next((s for s in _SAMPLES if s["n"] == n), None)
    if not sample:
        raise HTTPException(status_code=404, detail="Sample not found.")
    recording = _RECORDED_DIR / f"sample{n}.json"
    job = _new_job(mode)
    job.sample = n
    if not live and recording.exists():
        await upsert_job(job.job_id, job.model_dump())
        background_tasks.add_task(_replay, job.job_id, json.loads(recording.read_text(encoding="utf-8")))
        return {"job_id": job.job_id}
    sample_path = _SAMPLES_DIR / str(sample["file"])
    if not sample_path.exists():
        raise HTTPException(status_code=503, detail="Sample file not available.")
    text = sample_path.read_text(encoding="utf-8")
    await upsert_job(job.job_id, job.model_dump())
    background_tasks.add_task(_run_pipeline, job.job_id, None, text)
    return {"job_id": job.job_id}


_RECORDED_DIR = _SAMPLES_DIR / "recorded"
_REPLAY_PAUSE = {"citation.resolved": 0.45, "citation.done": 0.25, "claims.linked": 0.6, "refs.parsed": 0.6}


async def _replay(job_id: str, recording: dict) -> None:
    """Stream a saved run of a sample at a readable pace, so the demo never waits on free-tier quotas."""
    from ..store.db import append_event, get_job
    job = await get_job(job_id)
    if not job:
        return
    job.update(status="running", recorded_at=recording["recorded_at"], recorded_nli=bool(recording.get("nli_used")))
    await upsert_job(job_id, job)
    for i, ev in enumerate(recording["events"], start=1):
        if ev["type"] == "claims.linked":  # the report typesets the essay as soon as claims arrive
            job["text"] = recording["job"].get("text")
            await upsert_job(job_id, job)
        await append_event(job_id, i, ev["type"], ev["data"])
        if ev["type"] == "job.completed":
            job.update(recording["job"], status="completed")
            await upsert_job(job_id, job)
        await asyncio.sleep(_REPLAY_PAUSE.get(ev["type"], 0.2))


@router.post("/jobs/{job_id}/repair/{ref_id}")
@limiter.limit("10/minute;60/day")  # counted apart from checks: a repair spends a few Gemini calls
async def repair_citation(job_id: str, ref_id: str, request: Request):
    """'Read it before you cite it', run only when the reader asks. Never edits the essay."""
    from ..models.schemas import CitationResult
    from ..pipeline import repair
    from ..store.db import update_job

    job = await get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="This report doesn't exist or has expired.")
    if job.get("status") != "completed":
        raise HTTPException(status_code=409, detail="Wait for the check to finish.")
    if saved := (job.get("repairs") or {}).get(ref_id):
        return saved
    raw = next((r for r in job.get("results") or [] if r.get("ref", {}).get("ref_id") == ref_id), None)
    if raw is None:
        raise HTTPException(status_code=404, detail="No such reference in this report.")
    result = CitationResult.model_validate(raw)
    if repair.kind_for(result) is None:
        raise HTTPException(status_code=422, detail="This citation doesn't need repairing.")

    recorded = _RECORDED_DIR / f"sample{job.get('sample')}_repairs.json"
    if job.get("recorded_at") and recorded.exists():
        # A replayed sample replays its saved repairs too, so the demo never waits on Gemini.
        out = json.loads(recorded.read_text(encoding="utf-8")).get(ref_id) or await repair.run(result)
    else:
        out = await repair.run(result)

    if out["status"] != "could_not_check":  # an outage is worth retrying, so it isn't kept
        latest = await get_job(job_id)
        if latest:
            latest["repairs"] = {**(latest.get("repairs") or {}), ref_id: out}
            await update_job(job_id, latest)  # stored on the job, so it expires and deletes with it
    return out
