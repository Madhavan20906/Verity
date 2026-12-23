import json
from datetime import UTC, datetime
from pathlib import Path

import aiosqlite

_conn: aiosqlite.Connection | None = None


async def init_db(url: str) -> None:
    global _conn
    # Strip the aiosqlite driver prefix to get the file path
    path = url.replace("sqlite+aiosqlite:///", "")
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    _conn = await aiosqlite.connect(path)
    _conn.row_factory = aiosqlite.Row
    await _conn.executescript("""
        CREATE TABLE IF NOT EXISTS jobs (
            job_id TEXT PRIMARY KEY,
            status TEXT NOT NULL DEFAULT 'queued',
            mode TEXT NOT NULL DEFAULT 'teacher',
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            data TEXT,
            cached INTEGER DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS api_cache (
            cache_key TEXT PRIMARY KEY,
            response TEXT NOT NULL,
            cached_at TEXT NOT NULL,
            expires_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS job_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            job_id TEXT NOT NULL,
            event_id INTEGER NOT NULL,
            event_type TEXT NOT NULL,
            payload TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_job_events_job_id ON job_events(job_id, event_id);
        CREATE INDEX IF NOT EXISTS idx_jobs_expires ON jobs(expires_at);
        CREATE INDEX IF NOT EXISTS idx_cache_expires ON api_cache(expires_at);
    """)
    await _conn.commit()


async def get_db() -> aiosqlite.Connection:
    if _conn is None:
        raise RuntimeError("DB not initialized")
    return _conn


async def upsert_job(job_id: str, data: dict) -> None:
    db = await get_db()
    await db.execute(
        """INSERT OR REPLACE INTO jobs (job_id, status, mode, created_at, expires_at, data, cached)
           VALUES (:job_id, :status, :mode, :created_at, :expires_at, :data, :cached)""",
        {
            "job_id": job_id,
            "status": data.get("status", "queued"),
            "mode": data.get("mode", "teacher"),
            "created_at": data["created_at"],
            "expires_at": data["expires_at"],
            "data": json.dumps(data),
            "cached": int(data.get("cached", False)),
        },
    )
    await db.commit()


async def update_job(job_id: str, data: dict) -> None:
    """Save progress, but never bring back a job the user has deleted."""
    if await get_job(job_id) is not None:
        await upsert_job(job_id, data)


async def get_job(job_id: str) -> dict | None:
    db = await get_db()
    now = datetime.now(UTC).isoformat()
    async with db.execute("SELECT data FROM jobs WHERE job_id = ? AND expires_at > ?", (job_id, now)) as cur:
        row = await cur.fetchone()
    return json.loads(row["data"]) if row else None


async def append_event(job_id: str, event_id: int, event_type: str, payload: dict) -> None:
    from datetime import UTC, datetime
    db = await get_db()
    await db.execute(
        "INSERT INTO job_events (job_id, event_id, event_type, payload, created_at) VALUES (?,?,?,?,?)",
        (job_id, event_id, event_type, json.dumps(payload), datetime.now(UTC).isoformat()),
    )
    await db.commit()


async def get_events_since(job_id: str, since_id: int) -> list[dict]:
    db = await get_db()
    async with db.execute(
        "SELECT event_id, event_type, payload FROM job_events WHERE job_id=? AND event_id>? ORDER BY event_id",
        (job_id, since_id),
    ) as cur:
        rows = await cur.fetchall()
    return [{"id": r["event_id"], "type": r["event_type"], "data": json.loads(r["payload"])} for r in rows]
