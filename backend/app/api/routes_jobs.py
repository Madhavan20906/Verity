import uuid
from datetime import datetime, timedelta, UTC
from fastapi import APIRouter, HTTPException, Request, UploadFile, File, Form
from fastapi.responses import JSONResponse

from ..config import get_settings
from ..models.schemas import Job, JobSummary
from ..store.db import upsert_job, get_job

router = APIRouter()
settings = get_settings()


def _new_job(mode: str, cached: bool = False) -> Job:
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
    mode: str = Form("teacher"),
    text: str | None = Form(None),
    file: UploadFile | None = File(None),
):
    if not text and not file:
        raise HTTPException(status_code=422, detail="Provide text or a file.")
    if file and file.size and file.size > settings.max_file_size_bytes:
        raise HTTPException(status_code=413, detail="File too large (max 10 MB).")

    job = _new_job(mode)
    await upsert_job(job.job_id, job.model_dump())

    # Pipeline runs as a background task (wired in Phase 2)
    return {"job_id": job.job_id}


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


@router.get("/samples")
async def list_samples():
    return [
        {"n": 1, "label": "Student essay (mixed issues)", "topic": "Does homework improve learning?"},
        {"n": 2, "label": "Clean literature review", "topic": "Metacognition in higher education"},
        {"n": 3, "label": "LLM-generated essay", "topic": "Climate change mitigation strategies"},
    ]
