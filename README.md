# Verity — Citation Checker

> Every citation, checked against the source.

[![CI](https://github.com/Madhavan20906/verity/actions/workflows/ci.yml/badge.svg)](https://github.com/Madhavan20906/verity/actions)

**Live demo:** _coming Dec 4_  
**Demo video:** _coming Dec 6_

---

Verity checks that each reference in an essay:
1. **Exists** — looked up in Crossref, OpenAlex, Semantic Scholar
2. **Is accurate** — title/authors/year/venue match what was written
3. **Isn't retracted** — Crossref + Retraction Watch data
4. **Supports the claim** — NLI + LLM judge with a verified verbatim quote from the source

Every verdict has evidence. No verdict is automatic. Humans review.

## Verdict taxonomy

| Source | Meaning |
|---|---|
| ✅ VERIFIED | Matched with high confidence; details consistent |
| ⚠️ METADATA_MISMATCH | Real paper found, but year/author/title/venue differ |
| ❌ NOT_FOUND | No match in all 3 indexes (journal/conf refs) |
| 🚫 RETRACTED | Paper has a retraction notice |
| ❓ UNVERIFIABLE_TYPE | Book/report/thesis — may not be indexed |

| Support | Meaning |
|---|---|
| ✅ SUPPORTED | Source directly supports the claim (verified quote) |
| ⚡ PARTIAL | Supports part; a key element differs |
| ⛔ UNSUPPORTED | Source doesn't establish the claim |
| 🔄 CONTRADICTED | Source says the opposite |
| 🔒 NO_ACCESS | No abstract or open-access text available |
| 👁️ NEEDS_REVIEW | Signals disagree; human review recommended |

## Quickstart

```bash
cp .env.example .env
# Edit .env: add GEMINI_API_KEY, CROSSREF_MAILTO, OPENALEX_MAILTO
docker compose up
# Frontend: cd frontend && npm install && npm run dev
```

Backend: `http://localhost:8000`  
Frontend: `http://localhost:3000`

## Running the benchmark

```bash
cd backend
pip install -e ".[dev]"
python scripts/build_benchmark.py    # builds benchmark/citations.jsonl
python scripts/run_eval.py           # outputs benchmark/results/latest.json
```

## Tests

```bash
cd backend && pytest tests/unit -v
```

## Project structure

```
verity/
├── backend/          FastAPI + pipeline
├── frontend/         Next.js 15 + Tailwind
├── benchmark/        citations.jsonl + results
├── samples/          3 sample essays + expected verdicts
├── .github/workflows CI + keepalive
└── DECISIONS.md      Architecture decisions log
```

## Tech stack

Backend: Python 3.11, FastAPI, DeBERTa-v3 NLI, bge-small embeddings, Gemini Flash, Crossref/OpenAlex/Semantic Scholar, Unpaywall.  
Frontend: Next.js 15, TypeScript, Tailwind CSS, Fraunces + Inter typography.

## Responsible AI

Verity is a **verification tool, not a detection tool**. It never claims text was AI-written. See [/about](/about) and the [limitations](THIRD_PARTY.md).

## Author

Madhavan P — 3rd-year CSE, Chennai Institute of Technology  
Built for SLAY HACKS 2026 (Nov 7 – Dec 7, 2026)
