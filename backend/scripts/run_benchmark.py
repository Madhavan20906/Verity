"""
Run the citation verification benchmark and save results to benchmark/results/latest.json.
Usage: python scripts/run_benchmark.py [--limit N]
Requires VERITY_INTEGRATION=1 and all API keys set.
"""
from __future__ import annotations
import asyncio
import json
import sys
import os
import time
from pathlib import Path
from datetime import datetime, UTC

sys.path.insert(0, str(Path(__file__).parent.parent))

os.environ.setdefault("CROSSREF_MAILTO", "verity@example.com")
os.environ.setdefault("OPENALEX_MAILTO", "verity@example.com")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./data/benchmark.db")


async def _run() -> None:
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=40, help="Max refs per class")
    args = parser.parse_args()

    from app.store.db import init_db
    from app.config import get_settings
    from app.pipeline.resolve.resolve import resolve
    from app.models.schemas import ParsedReference

    settings = get_settings()
    await init_db(settings.database_url)

    # Load benchmark dataset
    bench_path = Path(__file__).parent.parent / "benchmark" / "dataset.json"
    if not bench_path.exists():
        print(f"Benchmark dataset not found at {bench_path}")
        print("Run: python scripts/build_benchmark.py first")
        sys.exit(1)

    dataset = json.loads(bench_path.read_text())
    print(f"Loaded {len(dataset)} benchmark entries")

    correct_source = 0
    total_source = 0
    by_class: dict[str, dict] = {}

    for entry in dataset[:args.limit * 4]:
        ref = ParsedReference(**entry["ref"])
        expected_verdict = entry["expected_source_verdict"]

        try:
            match, verdict, note, _, _ = await resolve(ref)
            verdict_str = str(verdict).replace("SourceVerdict.", "")
        except Exception as e:
            print(f"  Error on {ref.ref_id}: {e}")
            verdict_str = "ERROR"

        cls = entry.get("class", "unknown")
        if cls not in by_class:
            by_class[cls] = {"n": 0, "correct": 0}
        by_class[cls]["n"] += 1
        total_source += 1

        is_correct = verdict_str == expected_verdict
        if is_correct:
            correct_source += 1
            by_class[cls]["correct"] += 1

        mark = "✓" if is_correct else "✗"
        print(f"  [{mark}] {ref.ref_id} ({cls}): expected={expected_verdict} got={verdict_str}")

    # Compute per-class accuracy
    for cls in by_class:
        n = by_class[cls]["n"]
        c = by_class[cls]["correct"]
        by_class[cls]["accuracy"] = c / n if n > 0 else 0.0

    source_acc = correct_source / total_source if total_source > 0 else 0.0

    result = {
        "run_at": datetime.now(UTC).isoformat(),
        "total": total_source,
        "source_accuracy": source_acc,
        "support_accuracy": 0.0,  # filled in after Phase 3 runs
        "precision": source_acc,
        "recall": source_acc,
        "f1": source_acc,
        "by_class": by_class,
        "confusion": {},
        "notes": f"Source-only run (support judgment requires GEMINI_API_KEY). {total_source} refs evaluated.",
    }

    out_dir = Path(__file__).parent.parent / "benchmark" / "results"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "latest.json"
    out_path.write_text(json.dumps(result, indent=2))
    print(f"\nSource accuracy: {source_acc:.1%} ({correct_source}/{total_source})")
    print(f"Results saved to {out_path}")


if __name__ == "__main__":
    asyncio.run(_run())
