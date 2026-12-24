# Verity — Citation Verification at Scale

> *Every citation, checked against the source.*

[![CI](https://github.com/Madhavan20906/Verity/actions/workflows/ci.yml/badge.svg)](https://github.com/Madhavan20906/Verity/actions)
[![Python 3.11+](https://img.shields.io/badge/python-3.11%2B-blue)](https://python.org)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**Live demo:** [verity-bay-two.vercel.app](https://verity-bay-two.vercel.app) (free hosting: the first check after the backend has been idle takes ~1 minute to wake it) · **Submission:** [SLAY HACKS 2026](https://slayy-hacks.devpost.com/)

---

## Judges: the 60-second path

1. Open the [live demo](https://verity-bay-two.vercel.app) and choose **Check a sample essay** (a saved run of the real pipeline, so it opens in seconds).
2. Click the **Hviid et al. (2019)** claim: the essay says the opposite of what the paper found. Read both side by side.
3. Click **Wakefield (1998)**: retracted, with a link to the notice. Then the invented study, which is in no index.
4. Under **Read it before you cite it**, press **Suggest faithful wording** on the Hviid slip: a rewrite that says only what the verified quote says, side by side with the original. On the invented study, **Find real sources** searches Crossref and OpenAlex and says plainly that no paper supports that claim.

Then paste your own essay, or press **Re-run it live**.

---

Verity checks every reference in an academic essay against the scholarly record:

| Check | What it verifies |
|-------|-----------------|
| **Exists** | Looked up in Crossref, OpenAlex, Semantic Scholar |
| **Accurate** | Title / authors / year / venue match what was written |
| **Not retracted** | Crossref retraction links + Retraction Watch via OpenAlex |
| **Supports the claim** | NLI (DeBERTa-v3) + Gemini Flash judge the sentence that cites the source (in a multi-citation sentence, only the part that belongs to it), returning a verbatim quote as evidence |
| **Repair, on request** | *Read it before you cite it*: for an unfindable citation, real papers from Crossref/OpenAlex that support the claim, each with a verified quote; for a misstated claim, wording that says only what the quote says |

Every Supported, Partly supported or Contradicted verdict comes with the quote behind it. No verdict is automatic. Humans review.

---

## Architecture

```
Browser ──POST essay──▶ FastAPI ──background task──▶ Pipeline
                              ◀──SSE events────────────
Pipeline:
  ingest → sections → parse_refs (LLM) → link_claims
  → resolve [Crossref / OpenAlex / Semantic Scholar]
  → retraction check
  → evidence retrieval [Unpaywall → OA PDF / abstract]
  → NLI scoring [DeBERTa-v3-base]
  → support judgment [Gemini Flash]
  → aggregate → SSE stream to browser
```

**Models (full pipeline; downloaded at Docker build time, skipped on the free hosted demo):**
- `BAAI/bge-small-en-v1.5` — 100 MB sentence embeddings
- `cross-encoder/nli-deberta-v3-base` — 700 MB NLI scoring

**Storage:** SQLite via aiosqlite. Essays, reports and cached model answers expire after 24 h; public index records are cached 7 days.

---

## Verdict taxonomy

### Source verdicts
| Verdict | Meaning |
|---------|---------|
| `VERIFIED` | Source found; metadata matches (score ≥ 0.85) |
| `METADATA_MISMATCH` | Source found but details differ (score 0.60–0.85) |
| `NOT_FOUND` | No indexed match (score < 0.60): not proof of fabrication, check by hand |
| `RETRACTED` | Paper has a retraction or expression-of-concern notice |
| `UNVERIFIABLE_TYPE` | Book/thesis/report — not in scholarly indexes |
| `COULD_NOT_CHECK` | A service was down, so nothing is claimed about the source |

### Support verdicts
| Verdict | Meaning |
|---------|---------|
| `SUPPORTED` | A passage directly entails the claim |
| `PARTIAL` | Passage supports part; a key element (number, population, causality) differs |
| `UNSUPPORTED` | Passages are related but don't establish the claim |
| `CONTRADICTED` | A passage states the opposite |
| `NO_ACCESS` | No text available to check |
| `NEEDS_REVIEW` | NLI uncertain (< 0.6 confidence) — flag for human review |

---

## Quickstart

### Docker (recommended)
```bash
cp .env.example .env
# Add GEMINI_API_KEY, CROSSREF_MAILTO, OPENALEX_MAILTO
docker compose up --build
```
Backend → `http://localhost:8000`. Docker runs the backend only; start the frontend as in *Local dev* below.

### Local dev
```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev,ml]"   # drop ml and set LOCAL_MODELS=false for a light install
cp ../.env.example ../.env   # fill in keys
uvicorn app.main:app --reload

# Frontend (new terminal)
cd frontend
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > .env.local
npm run dev
```

### CLI (no frontend)
```bash
cd backend
python scripts/verity_check.py samples/sample1_homework.txt
```

---

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GEMINI_API_KEY` | **Yes** | Google AI Studio key |
| `CROSSREF_MAILTO` | Recommended | Polite pool access |
| `OPENALEX_MAILTO` | Recommended | Polite pool access |
| `OPENALEX_API_KEY` | No | Free key from openalex.org/settings/api (10× the no-key budget); sent only as an `Authorization: Bearer` header. Without it, anonymous searches may be throttled under load |
| `UNPAYWALL_EMAIL` | Recommended | OA PDF lookup |
| `SEMANTIC_SCHOLAR_API_KEY` | No | Without a key the shared public pool often throttles; Verity treats that as an outage, never as "not found" |
| `DATABASE_URL` | No | Default: `sqlite+aiosqlite:///./data/verity.db` |
| `NEXT_PUBLIC_API_URL` | Frontend | Backend URL |

---

## Sample essays

The hosted demo replays a saved run of each sample (recorded by `scripts/record_samples.py`; the report says whether the local NLI model took part), so samples open in seconds and never depend on free-tier quotas. The report says so, and **Re-run it live** starts a fresh check. Pasted essays always run live.

| # | Topic | Expected |
|---|-------|---------|
| 4 | Chatbot answer: do vaccines cause autism? | One of every problem: fabricated study (NOT\_FOUND), Wakefield 1998 (RETRACTED, with the 2010 notice), Hviid 2019 cited for the opposite of its finding (CONTRADICTED), Madsen 2002 with the wrong year (METADATA\_MISMATCH), Jain 2015 (SUPPORTED), a WHO web page (UNVERIFIABLE) |
| 1 | Homework & achievement | 3× VERIFIED (Hattie 2009 with a note: indexed as 2008); 1× UNVERIFIABLE book; Cooper partly supported |
| 2 | Metacognition in higher education | 5× VERIFIED and SUPPORTED: open-access papers, each cited for what it says |
| 3 | Climate change mitigation | 2× real refs; 2× fabricated → NOT\_FOUND |

---

## Tests

```bash
cd backend
pytest tests/unit/ -v                           # 255 unit tests, no network
VERITY_INTEGRATION=1 pytest tests/integration/  # end-to-end, needs API keys
```

---

## Benchmark

Source verdicts on 53 unique references (repeated rows counted once), from `backend/benchmark/results/latest.json`:

| | Value |
|---|---|
| Accuracy | 92.5% |
| Precision / recall at flagging a problem citation | 0.933 / 0.933 |
| Untouched dev split, before matcher fixes (2 Dec 2026) | 76.9% |
| Later run with OpenAlex answering every search | same 92.5% accuracy, F1 0.903 (two grey-literature items marked "details differ") |

| Class | n | Correct | Accuracy |
|---|---|---|---|
| Real papers (should pass) | 28 | 28 | 100% |
| Fabricated (should be not found) | 5 | 5 | 100% |
| Wrong details (should be flagged) | 10 | 9 | 90% |
| Books and reports (should be not indexed) | 10 | 7 | 70% |

This is a development-set figure: every item was inspected while fixing matcher bugs. **Claim support is not measured**, because the dataset's support labels are auto-generated and not yet checked by a person.

```bash
cd backend
python scripts/build_benchmark.py   # builds benchmark/citations.jsonl
python scripts/run_benchmark.py     # outputs benchmark/results/latest.json
```
Results are displayed at `/eval`.

---

## Deployment

- **Frontend → Vercel.** Import the repo, root directory `frontend`, set `NEXT_PUBLIC_API_URL` to the backend URL.
- **Backend → Render free tier** via `render.yaml` (New → Blueprint, then enter `GEMINI_API_KEY`). Free hosts give 512 MB, so the hosted demo runs with `LOCAL_MODELS=false`: evidence passages are ranked lexically and Gemini judges claim support on its own, abstaining with `NEEDS_REVIEW` when it is unavailable. No torch is installed.
- **Full pipeline (DeBERTa NLI + bge embeddings):** `docker compose up --build` locally, or any host with ~2 GB RAM using `backend/Dockerfile`, which installs the `[ml]` extra.
- **Gemini quota:** `GEMINI_MODEL` takes a comma-separated fallback chain; answers are cached by prompt, so repeated sample runs cost nothing.

---

## Project structure

```
verity/
├── backend/
│   ├── app/
│   │   ├── api/          FastAPI routes + SSE + middleware
│   │   ├── llm/          Gemini client + prompts
│   │   ├── models/       Pydantic schemas + verdict enums
│   │   ├── pipeline/     ingest → resolve → evidence → NLI → support
│   │   ├── store/        SQLite (aiosqlite) + cache + TTL cleanup
│   │   └── util/         text normalization + DOI extraction
│   ├── scripts/          CLI tools + benchmark runner
│   ├── samples/          4 built-in essays + recorded runs (and saved repairs for the chatbot sample)
│   └── tests/            255 unit + 3 integration tests
├── frontend/
│   ├── app/              Next.js App Router pages
│   ├── components/       manuscript, marks, ledger, dossier, command palette
│   └── lib/              API client, SSE subscription, verdict utils
├── .github/workflows/    CI (ruff+mypy+pytest+eslint+build) + keepalive
├── render.yaml           One-click Render deploy
├── docker-compose.yml    Local dev
├── DECISIONS.md          Architecture decision log
└── THIRD_PARTY.md        Licenses
```

---

## Responsible AI

- **Verification, not accusation.** A flagged citation may be an honest mistake or a database gap.
- **Evidence or abstain.** `SUPPORTED`, `PARTIAL` and `CONTRADICTED` need a passage found word for word in the source. No quote → `NEEDS_REVIEW`; no text → `NO_ACCESS`.
- **Human review.** Results are for teachers and students to review; nothing is automated.
- **No AI-text detection.** Excluded by design — biased against non-native writers.
- **No PII stored.** Essays are processed, stored for ≤ 24 h (expired reports are refused at once and deleted by an hourly sweep), and never used for training.
- **Rate limited.** 5 checks a minute and 30 a day per connection, and separately 10 repairs a minute and 60 a day, so one visitor can't drain the shared free quota.
- **Outages are not accusations.** If Crossref, or two of the three indexes, fail to answer, the reference is marked "couldn't check", never "not found". Each Gemini call has a 40-second limit and falls through to the next model.
- **Repairs are suggestions, never edits.** Every suggested paper comes from an index response, never from Gemini, and is shown only with a quote found word for word in it; retracted papers are dropped. No verified quote, no rewrite, and a rewrite that adds a number the quote lacks is refused. A failed index or Gemini call reads "couldn't check", never "no papers exist". Results live on the report, so they expire and delete with it.

See [/about](/about) for full principles and limitations.

---

## Author

**Madhavan P** · 3rd-year CSE · Chennai Institute of Technology  
Built for **SLAY HACKS 2026**
