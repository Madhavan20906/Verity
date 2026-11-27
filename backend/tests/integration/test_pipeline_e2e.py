"""
Phase 2 end-to-end integration tests.
These tests require internet access and hit real scholarly APIs.
Skip in CI unless explicitly enabled.
"""
from __future__ import annotations
import os
import uuid
import pytest
from pathlib import Path

pytestmark = pytest.mark.skipif(
    os.environ.get("VERITY_INTEGRATION") != "1",
    reason="Set VERITY_INTEGRATION=1 to run end-to-end tests",
)

SAMPLES_DIR = Path(__file__).parent.parent / "samples"


async def _init_and_run(text: str) -> dict:
    from app.store.db import init_db
    from app.store.db import upsert_job
    from app.pipeline.orchestrator import run_pipeline
    from datetime import datetime, timedelta, UTC

    db_url = "sqlite+aiosqlite:///./data/test_e2e.db"
    await init_db(db_url)

    job_id = str(uuid.uuid4())
    now = datetime.now(UTC)
    await upsert_job(job_id, {
        "job_id": job_id, "mode": "teacher", "status": "queued",
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(hours=1)).isoformat(),
        "words": 0, "pages": 0, "summary": {}, "results": [], "cached": False,
        "degraded_sources": [], "error": None,
    })

    job = await run_pipeline(job_id, raw_text=text)
    return job


@pytest.mark.asyncio
async def test_sample1_homework():
    text = (SAMPLES_DIR / "sample1_homework.txt").read_text()
    job = await _init_and_run(text)
    assert job.status == "completed"
    assert job.summary.total >= 3
    assert job.summary.verified >= 2


@pytest.mark.asyncio
async def test_sample2_metacognition():
    text = (SAMPLES_DIR / "sample2_metacognition.txt").read_text()
    job = await _init_and_run(text)
    assert job.status == "completed"
    assert job.summary.total >= 3
    assert job.summary.verified >= 2


@pytest.mark.asyncio
async def test_sample3_fabricated():
    text = (SAMPLES_DIR / "sample3_fabricated.txt").read_text()
    job = await _init_and_run(text)
    assert job.status == "completed"
    # Sample 3 has 2 real refs (Jacobson 2017, Clack 2017) and 2 fabricated ones
    # Fabricated ones should be NOT_FOUND or METADATA_MISMATCH
    assert job.summary.total >= 3
    not_real = job.summary.not_found + job.summary.metadata_mismatch
    assert not_real >= 1, "Expected at least one fabricated/not-found reference"
