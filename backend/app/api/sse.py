"""SSE streaming for job events (§7.11)."""
from __future__ import annotations

import asyncio
import json

import structlog
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from ..store.db import get_events_since, get_job

log = structlog.get_logger()
router = APIRouter()

_HEARTBEAT_INTERVAL = 15  # seconds


async def _event_stream(job_id: str, last_id: int, request: Request):
    """Yield SSE events, replaying missed ones then streaming new ones."""
    # Replay missed events
    missed = await get_events_since(job_id, last_id)
    for ev in missed:
        yield f"id: {ev['id']}\nevent: {ev['type']}\ndata: {json.dumps(ev['data'])}\n\n"
        last_id = ev["id"]

    # Stream new events
    poll_interval = 0.5  # seconds
    idle = 0.0

    while True:
        if await request.is_disconnected():
            break

        job = await get_job(job_id)
        if job is None:  # deleted or expired while streaming
            break
        if job.get("status") in ("completed", "error"):
            # Send any remaining events then close
            new_evs = await get_events_since(job_id, last_id)
            for ev in new_evs:
                yield f"id: {ev['id']}\nevent: {ev['type']}\ndata: {json.dumps(ev['data'])}\n\n"
            break

        new_evs = await get_events_since(job_id, last_id)
        if new_evs:
            for ev in new_evs:
                yield f"id: {ev['id']}\nevent: {ev['type']}\ndata: {json.dumps(ev['data'])}\n\n"
            last_id = new_evs[-1]["id"]
            idle = 0.0
        else:
            idle += poll_interval
            if idle >= _HEARTBEAT_INTERVAL:
                yield ": heartbeat\n\n"
                idle = 0.0

        await asyncio.sleep(poll_interval)


@router.get("/jobs/{job_id}/events")
async def job_events(job_id: str, request: Request, lastEventId: int = 0):
    job = await get_job(job_id)
    if job is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Job not found")

    return StreamingResponse(
        _event_stream(job_id, lastEventId, request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )
