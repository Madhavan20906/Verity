# Verity — Architecture Decisions

## Decision log (newest first)

### 2026-11-27 — Phase 0 setup

**D1: D drive as project root**
Path: `D:\verity`. All relative imports and scripts assume this root.

**D2: Gemini Flash as LLM**
Model ID set via `GEMINI_MODEL` env var (default `gemini-2.0-flash-exp`).
Confirm live model ID before Phase 2 by calling the API.

**D3: SQLite for all storage**
Jobs, results, API cache all in one SQLite DB via aiosqlite.
Upgrade to Postgres only if multi-instance is needed post-hackathon.

**D4: CPU-only models**
bge-small-en-v1.5 and cross-encoder/nli-deberta-v3-base run on CPU inside Docker.
No GPU required; acceptable latency for the ≤80 ref limit.

**D5: Match score thresholds (initial; tune on dev split in Phase 3)**
- score ≥ 0.85, no material diff → VERIFIED
- score ≥ 0.85, with diff → METADATA_MISMATCH
- 0.60 ≤ score < 0.85 → METADATA_MISMATCH (medium confidence)
- score < 0.60, journal/conf/preprint → NOT_FOUND
- score < 0.60, other type → UNVERIFIABLE_TYPE

**D6: HuggingFace Spaces (Docker) as backend host**
Railway is the fallback. Models baked into the Docker image (no cold-start downloads).

**D7: NLI label ordering**
Read `id2label` from model config at startup. Never hardcode label indices.

**D9: METADATA_MISMATCH vs NOT_FOUND for fabricated refs**
When a fabricated reference shares a topic with a real paper (score 0.60–0.85),
the system correctly returns METADATA_MISMATCH with "Did you mean…?". This is the
right behavior — it shows there's a real paper but the details don't match.
Completely fictional titles with no close match (score < 0.60) return NOT_FOUND.
Benchmark fabricated class must use titles that have no real match (score < 0.60),
not just metadata-corrupted real papers.

**D8: No single integrity score**
Counts and evidence only, per §7.9. No "similarity score" for students.
