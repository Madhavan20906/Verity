# SLAY HACKS 2026 — Submission Checklist

**Project:** Verity — Citation Verification at Scale  
**Deadline:** December 7, 2025  
**Team:** Madhavan P (solo)

---

## Pre-submission checklist

### Code quality
- [x] 42 unit tests pass (`pytest tests/unit -v`)
- [x] `ruff check app tests` — no errors
- [x] `mypy app --ignore-missing-imports` — no errors
- [x] `npm run typecheck` — no errors
- [x] `npm run build` — succeeds with NEXT_PUBLIC_API_URL set

### Security
- [x] `.env` in `.gitignore` — no secrets committed
- [x] `.env.example` with placeholder values only
- [x] Security headers middleware (CSP, X-Frame-Options, etc.)
- [x] Rate limiting via slowapi (10 jobs/hour/IP)
- [x] Input validation: file size limit (10 MB), word limit (15,000)

### Features
- [x] PDF / DOCX / plain-text ingestion
- [x] Reference section detection (regex + LLM fallback)
- [x] LLM reference parsing (Gemini Flash, batched)
- [x] In-text citation linking (numeric + author-year)
- [x] Source resolution (Crossref + OpenAlex + Semantic Scholar)
- [x] Retraction check (Crossref + OpenAlex)
- [x] Evidence retrieval (Unpaywall OA PDF → abstract fallback)
- [x] NLI scoring (DeBERTa-v3-base)
- [x] Support judgment (NLI + Gemini Flash arbitration)
- [x] SSE real-time streaming to browser
- [x] Frontend: upload, samples, progress bar, citation cards
- [x] Verdict colors + expandable evidence display
- [x] Evaluation page with benchmark charts

### Deploy
- [ ] Push `BACKEND_URL` secret to GitHub (for keepalive workflow)
- [ ] Deploy to Render via `render.yaml`
- [ ] Set all env vars in Render dashboard
- [ ] Verify `/api/health` returns 200
- [ ] Verify frontend loads and sample button works
- [ ] Add live demo URL to README

### Submission
- [ ] Record 3-minute demo video
- [ ] Submit project URL to hackathon platform
- [ ] Add demo video link to README

---

## GitHub Secrets to add before submit

| Secret | Value |
|--------|-------|
| `BACKEND_URL` | Your Render backend URL (e.g. `https://verity-backend.onrender.com`) |

---

## Demo script (3 minutes)

1. **[0:00]** Open the landing page. Show the hero and "how it works" section.
2. **[0:20]** Click "Student essay (mixed issues)". Show the SSE progress bar as citations resolve.
3. **[0:50]** Show the results: 2 VERIFIED (green), 2 UNVERIFIABLE (grey). Click to expand a VERIFIED card — show the match, score, and DOI.
4. **[1:30]** Go back. Click "LLM-generated essay". Show the NOT_FOUND verdicts for the fabricated references.
5. **[2:00]** Paste a real essay with a retracted paper reference. Show the RETRACTED verdict with the notice link.
6. **[2:30]** Show the /eval page with benchmark accuracy charts.
7. **[2:50]** Show the /about page — responsible AI principles and limitations.
