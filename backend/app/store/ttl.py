"""Background TTL cleanup for jobs and cache."""
import asyncio
from datetime import UTC, datetime

import structlog

from .cache import cache_cleanup
from .db import get_db

log = structlog.get_logger()


async def cleanup_loop(interval_seconds: int = 3600) -> None:
    """Delete expired essays at startup and then periodically; started from lifespan."""
    while True:
        try:
            db = await get_db()
            now = datetime.now(UTC).isoformat()
            cur = await db.execute("DELETE FROM jobs WHERE expires_at<?", (now,))
            await db.execute(
                "DELETE FROM job_events WHERE job_id NOT IN (SELECT job_id FROM jobs)"
            )
            await db.commit()
            deleted_cache = await cache_cleanup()
            log.info("ttl.cleanup", deleted_jobs=cur.rowcount, deleted_cache=deleted_cache)
        except Exception:
            log.exception("ttl.cleanup.error")
        await asyncio.sleep(interval_seconds)
