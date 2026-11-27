"""SQLite-backed API response cache with TTL."""
import json
from datetime import UTC, datetime, timedelta

from ..util.text import cache_key
from .db import get_db


async def cache_get(host: str, path: str, params: dict) -> dict | None:
    key = cache_key(host, path, params)
    db = await get_db()
    now = datetime.now(UTC).isoformat()
    async with db.execute(
        "SELECT response FROM api_cache WHERE cache_key=? AND expires_at>?", (key, now)
    ) as cur:
        row = await cur.fetchone()
    return json.loads(row["response"]) if row else None


async def cache_set(host: str, path: str, params: dict, response: dict, ttl_days: int = 7) -> None:
    key = cache_key(host, path, params)
    now = datetime.now(UTC)
    expires = (now + timedelta(days=ttl_days)).isoformat()
    db = await get_db()
    await db.execute(
        """INSERT OR REPLACE INTO api_cache (cache_key, response, cached_at, expires_at)
           VALUES (?, ?, ?, ?)""",
        (key, json.dumps(response), now.isoformat(), expires),
    )
    await db.commit()


async def cache_cleanup() -> int:
    """Delete expired cache entries. Returns count deleted."""
    db = await get_db()
    now = datetime.now(UTC).isoformat()
    cur = await db.execute("DELETE FROM api_cache WHERE expires_at<?", (now,))
    await db.commit()
    return cur.rowcount
