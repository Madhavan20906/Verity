"""
Phase 2 CLI: run the full pipeline on a text file or pasted text.
Usage:
  python scripts/verity_check.py samples/sample1_homework.txt
  python scripts/verity_check.py --text "Essay text..."
"""
from __future__ import annotations
import asyncio
import json
import sys
import os
from pathlib import Path

# Allow running from backend/ root
sys.path.insert(0, str(Path(__file__).parent.parent))


async def _run(path: Path | None, text: str | None) -> None:
    from app.store.db import init_db
    from app.config import get_settings
    from app.pipeline.orchestrator import run_pipeline
    import uuid

    settings = get_settings()

    db_path = Path("data")
    db_path.mkdir(exist_ok=True)
    db_url = settings.database_url
    await init_db(db_url)

    job_id = str(uuid.uuid4())

    # Create a minimal job record
    from app.store.db import upsert_job
    from datetime import datetime, timedelta, UTC
    now = datetime.now(UTC)
    await upsert_job(job_id, {
        "job_id": job_id,
        "mode": "teacher",
        "status": "queued",
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(hours=24)).isoformat(),
        "words": 0,
        "pages": 0,
        "summary": {},
        "results": [],
        "cached": False,
        "degraded_sources": [],
        "error": None,
    })

    events: list[tuple[str, dict]] = []

    async def on_event(event_type: str, payload: dict) -> None:
        events.append((event_type, payload))
        # Print stage progress
        stage_map = {
            "job.started": "  [1/6] Job started",
            "ingest.done": f"  [2/6] Ingested {payload.get('words',0)} words, {payload.get('pages',0)} pages",
            "refs.parsed": f"  [3/6] Parsed {payload.get('count',0)} references",
            "claims.linked": f"  [4/6] Linked {payload.get('count',0)} claim sentences",
            "citation.resolved": f"       [{payload.get('ref_id','')}] → {payload.get('source_verdict','')}",
            "citation.done": None,
            "job.completed": f"  [6/6] Complete",
            "job.error": f"  [!] Error: {payload.get('message','')}",
        }
        msg = stage_map.get(event_type)
        if msg:
            print(msg)

    print(f"\nRunning Verity pipeline on: {path or '(pasted text)'}")
    print("-" * 60)

    try:
        job = await run_pipeline(job_id, path=path, raw_text=text, emit=on_event)
        print("-" * 60)
        print("\nSummary:")
        s = job.summary if hasattr(job.summary, 'model_dump') else job.summary
        summary = s.model_dump() if hasattr(s, 'model_dump') else s
        for k, v in summary.items():
            if v:
                print(f"  {k}: {v}")

        print(f"\nResults ({len(job.results)} citations):")
        for r in job.results:
            ref = r.ref if hasattr(r.ref, 'model_dump') else r.ref
            match = r.match if r.match else None
            title = (ref.title or ref.raw[:60]).strip()
            sv = r.source_verdict
            score_str = f" (score={match.score:.2f})" if match else ""
            print(f"  [{ref.ref_id}] {sv}{score_str}")
            print(f"       {title[:70]}")
            if match and match.title:
                print(f"       → {match.source}: {match.title[:60]}")

    except Exception as e:
        print(f"\nPipeline error: {e}")
        import traceback
        traceback.print_exc()


def main() -> None:
    import argparse
    parser = argparse.ArgumentParser(description="Verity citation checker")
    parser.add_argument("file", nargs="?", help="Path to essay file")
    parser.add_argument("--text", help="Essay as text")
    args = parser.parse_args()

    if args.file:
        path = Path(args.file)
        if not path.exists():
            print(f"File not found: {path}")
            sys.exit(1)
        asyncio.run(_run(path, None))
    elif args.text:
        asyncio.run(_run(None, args.text))
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()
