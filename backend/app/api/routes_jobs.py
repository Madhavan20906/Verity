import tempfile
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Request, UploadFile

from ..config import get_settings
from ..models.schemas import Job
from ..store.db import get_job, upsert_job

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
    {"n": 1, "label": "Student essay (mixed issues)", "topic": "Does homework improve learning?", "file": "sample1_homework.txt"},
    {"n": 2, "label": "Clean literature review", "topic": "Metacognition in higher education", "file": "sample2_metacognition.txt"},
    {"n": 3, "label": "LLM-generated essay (fabricated refs)", "topic": "Climate change mitigation strategies", "file": "sample3_fabricated.txt"},
]

_SAMPLES_DIR = Path(__file__).parent.parent.parent / "samples"


@router.get("/samples")
async def list_samples():
    return [{"n": s["n"], "label": s["label"], "topic": s["topic"]} for s in _SAMPLES]


@router.post("/samples/{n}/submit")
async def submit_sample(
    n: int,
    request: Request,
    background_tasks: BackgroundTasks,
    mode: Literal["teacher", "student"] = "teacher",
):
    sample = next((s for s in _SAMPLES if s["n"] == n), None)
    if not sample:
        raise HTTPException(status_code=404, detail="Sample not found.")
    sample_path = _SAMPLES_DIR / str(sample["file"])
    if not sample_path.exists():
        raise HTTPException(status_code=503, detail="Sample file not available.")
    text = sample_path.read_text(encoding="utf-8")
    job = _new_job(mode)
    await upsert_job(job.job_id, job.model_dump())
    background_tasks.add_task(_run_pipeline, job.job_id, None, text)
    return {"job_id": job.job_id}
