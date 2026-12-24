"""
Run the source-verification benchmark on benchmark/citations.jsonl (default: rows marked "test"; not held out, see benchmark/README.md)
and save results to backend/benchmark/results/latest.json (served at /api/eval).
Usage: python scripts/run_benchmark.py [--split test|dev|all]
Needs GEMINI_API_KEY (references are parsed by the same LLM step as real essays).
"""
from __future__ import annotations

import asyncio
import json
import os
import sys
from collections import Counter, defaultdict
from datetime import UTC, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./data/benchmark.db")

DATASET = Path(__file__).parent.parent.parent / "benchmark" / "citations.jsonl"
OUT = Path(__file__).parent.parent / "benchmark" / "results" / "latest.json"
FLAGS = {"NOT_FOUND", "METADATA_MISMATCH", "RETRACTED"}


def score(rows: list[tuple[str, str]]) -> dict:
    """rows: (expected, got) source verdicts."""
    by_class: dict[str, dict] = defaultdict(lambda: {"n": 0, "correct": 0})
    confusion: dict[str, Counter] = defaultdict(Counter)
    for exp, got in rows:
        by_class[exp]["n"] += 1
        by_class[exp]["correct"] += exp == got
        confusion[exp][got] += 1
    for v in by_class.values():
        v["accuracy"] = v["correct"] / v["n"]
    tp = sum(exp in FLAGS and got in FLAGS for exp, got in rows)
    precision = tp / max(1, sum(got in FLAGS for _, got in rows))
    recall = tp / max(1, sum(exp in FLAGS for exp, _ in rows))
    return {
        "total": len(rows),
        "source_accuracy": sum(e == g for e, g in rows) / max(1, len(rows)),
        "precision": precision,
        "recall": recall,
        "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0.0,
        "by_class": dict(by_class),
        "confusion": {k: dict(v) for k, v in confusion.items()},
    }


async def _run() -> None:
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--split", default="test", choices=["test", "dev", "all"])
    args = parser.parse_args()

    from app.config import get_settings
    from app.pipeline.parse_refs import parse_references
    from app.pipeline.resolve.resolve import resolve
    from app.store.db import get_db, init_db

    await init_db(get_settings().database_url)

    items = [json.loads(line) for line in DATASET.read_text(encoding="utf-8").splitlines() if line.strip()]
    items = [i for i in items if args.split == "all" or i.get("split") == args.split]
    unique = list({i["reference_raw"]: i for i in reversed(items)}.values())[::-1]  # the dataset repeats some rows
    duplicates, items = len(items) - len(unique), unique
    print(f"Loaded {len(items)} unique {args.split} items from {DATASET} ({duplicates} duplicate rows skipped)")

    # One block → the parser batches 10 references per LLM call, same as a real essay.
    refs = await parse_references("\n\n".join(i["reference_raw"] for i in items))
    assert len(refs) == len(items), f"split {len(refs)} refs from {len(items)} items"

    rows: list[tuple[str, str]] = []
    items_out: list[dict] = []
    for item, ref in zip(items, refs, strict=True):
        expected = item["label_source"]
        try:
            _, verdict, *_ = await resolve(ref)
            got = getattr(verdict, "value", str(verdict))
        except Exception as e:
            print(f"  error on {item['id']}: {e}")
            got = "ERROR"
        rows.append((expected, got))
        items_out.append({"id": item["id"], "split": item.get("split"), "expected": expected, "got": got})
        print(f"  [{'ok' if got == expected else 'XX'}] {item['id']}: expected={expected} got={got}")

    result = score(rows)
    result.update({
        "run_at": datetime.now(UTC).isoformat(),
        "support_accuracy": 0.0,
        "items": items_out,
        "duplicates_skipped": duplicates,
        "notes": (
            f"Source verdicts only, on the {args.split} split ({result['total']} unique references: real papers, "
            "metadata-corrupted copies, fabricated references and books/reports; repeated rows are counted once). "
            "Precision and recall treat NOT_FOUND, METADATA_MISMATCH and RETRACTED as a flag. Claim-support accuracy "
            "is not reported: the dataset's support labels are auto-generated and not yet human-verified. Every item "
            "has now been inspected while fixing matcher bugs, so this is a development-set figure, not a held-out "
            "score. Before those fixes, the then-untouched dev split scored 76.9% (2 December 2026)."
        ),
    })
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(f"\nSource accuracy: {result['source_accuracy']:.1%}  F1: {result['f1']:.3f}  -> {OUT}")
    await (await get_db()).close()  # the open aiosqlite thread otherwise keeps the process alive


if __name__ == "__main__":
    assert score([("VERIFIED", "VERIFIED"), ("NOT_FOUND", "NOT_FOUND"), ("NOT_FOUND", "VERIFIED")])["recall"] == 0.5
    asyncio.run(_run())
