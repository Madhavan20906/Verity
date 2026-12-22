import json
from pathlib import Path

from app.api import routes_jobs
from app.store import db

RECORDING = Path(__file__).parents[2] / "samples" / "recorded" / "sample4.json"


async def test_replay_streams_events_then_completes(tmp_path, monkeypatch):
    async def no_sleep(_):
        return None

    monkeypatch.setattr(routes_jobs.asyncio, "sleep", no_sleep)
    await db.init_db(f"sqlite+aiosqlite:///{tmp_path / 't.db'}")
    try:
        recording = json.loads(RECORDING.read_text(encoding="utf-8"))
        job = routes_jobs._new_job("teacher")
        await db.upsert_job(job.job_id, job.model_dump())
        await routes_jobs._replay(job.job_id, recording)

        final = await db.get_job(job.job_id)
        events = await db.get_events_since(job.job_id, 0)
        assert final["status"] == "completed" and final["recorded_at"] == recording["recorded_at"]
        assert final["summary"] == recording["job"]["summary"] and final["text"]
        assert [e["type"] for e in events] == [e["type"] for e in recording["events"]]
        assert [e["id"] for e in events] == list(range(1, len(events) + 1))
    finally:
        await (await db.get_db()).close()
