# Verity — Architecture Decisions

## Decision log (newest first)

### 2026-12-24 — What changed since the first entries

- **Hosting (supersedes D6):** backend on Render's free tier (`render.yaml`, `LOCAL_MODELS=false`, so Gemini alone judges support), frontend on Vercel. Hugging Face Spaces and Railway were not used.
- **Path (D1):** any checkout location works; nothing depends on `D:\verity`.
- **A real DOI on another paper:** if the DOI's paper has a different title (or a different title and lead author), the DOI is ignored and the reference is searched by title: `NOT_FOUND` if nothing matches, `METADATA_MISMATCH` if the real paper is found, `COULD_NOT_CHECK` if the indexes are down. The claim is never judged against the DOI's paper.
- **Titles that say something else:** a title that differs from the record in a negation (not, no, never, without) or in any number is a title difference, however high the fuzzy score.
- **Notices:** only a full retraction, withdrawal or removal makes a source `RETRACTED`; an expression of concern or partial retraction is shown as a notice and support is still judged.

### 2026-11-27 — Phase 0 setup

**D1: D drive as project root**
Path: `D:\verity`. All relative imports and scripts assume this root.

**D2: Gemini Flash as LLM**
Model ID set via `GEMINI_MODEL` env var (default `gemini-3.5-flash`).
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


## 2026-12-24 — Gemini model order: Flash-Lite first

`GEMINI_MODEL` is now `gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash`. On the free tier, Flash allows
20 requests a day and 5 a minute (AI Studio, project "AI project"); both Flash-Lite models allow 500 a day and 15 a
minute. Flash ran out during testing, so most checks were judged by the fallbacks anyway. On the audit essay, run three
times per model with a cold cache and the NLI model off, 3.5 Flash-Lite gave the expected verdicts 3/3; 3.1 Flash-Lite
gave them whenever it answered, but returned 503 "high demand" in 2 of 3 runs. So 3.5 Flash-Lite goes first.
