# SLAY HACKS 2026 — Submission

**Project:** Verity: every citation, checked against the source
**Deadline:** 26 December 2026, 03:30 IST (Devpost)
**Team:** Madhavan P (solo)
**Live demo:** https://verity-bay-two.vercel.app
**Demo video:** https://youtu.be/hUe14QHnJ-s
**Source:** https://github.com/Madhavan20906/Verity

---

## Checklist

### Code quality
- [x] 262 unit tests pass (`pytest tests/unit -v`)
- [x] `ruff check app tests`, `mypy app`: clean
- [x] Frontend lint, typecheck, segment tests, 44/44 contrast pairs, production build: pass
- [x] CI green on `main`

### Security and privacy
- [x] No secrets in the repo; `.env.example` has placeholders only
- [x] CSP and security headers; 10 MB / 15,000-word limits
- [x] Rate limits: 5 checks/min and 30/day per connection; repairs 10/min and 60/day
- [x] Essays and reports deleted after 24 h, or at once with "Delete my data"

### Deploy
- [x] Frontend on Vercel, auto-deploys from `main`
- [x] Backend on Render free tier: https://verity-backend-t0t0.onrender.com (`/api/health` → 200)
- [x] Keep-alive workflow scheduled every 10 minutes through January, though GitHub often runs it hours late; the first check after the backend sleeps takes about a minute to wake it
- [x] Samples bundled with the frontend: they open even while the backend sleeps
- [x] Audit essay run on the live site after the final deploy (24 Dec): Taylor details differ + contradicted, Quill not found with the wrong-DOI note, Hviid and Cooper verified + supported

### Submission
- [x] README with screenshots, architecture, evaluation and limitations
- [x] Record the demo video (3:10)
- [x] Add the video link to Devpost (and to the README header)
- [ ] Submit on Devpost

> Don't push to `main` during judging: every push redeploys Render, which clears saved reports and makes the next check wait for a cold start.

---

## Demo

Demo video (3:10): https://youtu.be/hUe14QHnJ-s

---

## Devpost write-up (paste into the form)

### Tagline
Every citation, checked against the source. Verity finds each paper an essay cites, checks it's real and correctly described, flags retractions, and reads the paper to see whether it says what the essay claims, with the quote to prove it.

### Inspiration
AI writing tools produce references that look perfect: plausible titles, real-sounding authors, believable journals, sometimes a DOI. Some of those papers don't exist. Others are real, but the sentence citing it says something the paper never said, or the opposite of what it found. That second kind passes every "does this DOI resolve?" check and quietly survives into essays and theses.

Teachers can't read 450 papers to grade 30 essays, and the usual substitute, AI-text detection, answers a different question unreliably and is biased against non-native English writers. I wanted a tool that checks the **citations**, not the **writer**, and shows its evidence every time.

### What it does
Upload or paste an essay (text, PDF or Word). For every reference, Verity answers four questions:

1. **Does the paper exist?** DOI lookup, then title search across Crossref, OpenAlex and Semantic Scholar at once, with fuzzy matching.
2. **Is it described correctly?** Title, authors, year, venue and DOI compared field by field. It catches a real DOI pasted onto an invented paper, and a title with its "not" removed.
3. **Has it been retracted?** Crossref notices (including Retraction Watch data) and OpenAlex.
4. **Does it support the claim?** It reads the paper's open-access full text or abstract, scores passages with an NLI model, and asks Gemini to judge. Gemini must quote the source, and Verity checks the quote appears in the source word for word. No verified quote, no Supported, Partly supported or Contradicted verdict.

Then **Read it before you cite it**, on request: real papers that support a claim whose citation couldn't be found (each with a verified quote), or a rewrite of a misstated claim that says only what the source says.

The result is a **proofreader's marked-up manuscript**: a hand-drawn mark on every cited sentence, a ledger of verdicts, an evidence dossier sorted most serious first, and a thread from each claim to the passage that judges it. Teacher and Student views, agree/override review, keyboard shortcuts and a printable referee's report are included.

### How I built it
- **Backend:** FastAPI with a background pipeline that streams every step to the browser over Server-Sent Events, and SQLite for jobs, events and caches (everything expires after 24 h).
- **Pipeline:** ingest (PyMuPDF, python-docx, with PDF line-break repair) → find the reference list → Gemini parses references (regex fallback) → deterministic claim linking (numeric, author-year, narrative, MLA, follow-on sentences, per-source parts of multi-citation sentences) → resolve across three indexes with a weighted matcher → retraction check → evidence (OpenAlex/Unpaywall open-access PDF, then abstracts from OpenAlex, Europe PMC or Semantic Scholar) → NLI + Gemini judging with verbatim quote verification.
- **Frontend:** Next.js 15, React 19, Tailwind and Motion, designed as an annotated manuscript rather than a dashboard. Verdicts use distinct proofreader's marks, so they survive grayscale and print.
- **Free everywhere:** Vercel, Render's free tier, Gemini's free tier, and open scholarly APIs. Sample reports are bundled with the site and replay in the browser, so they work even when the free backend is asleep.

### AI implementation
- **Gemini** (3.5 Flash-Lite → 3.1 Flash-Lite → Flash fallback chain, 40 s limit per call) parses messy reference lists into structured records, finds the reference section in unusual layouts, judges claim support, writes search queries for repairs, and writes faithful rewrites.
- **DeBERTa-v3 NLI** (`cross-encoder/nli-deberta-v3-base`) scores passages first; confident entailment skips the Gemini call. A contradiction is never reported on NLI alone.
- **bge-small-en-v1.5** embeddings pick the passages closest to the claim from full text.
- **Guardrails that make the AI trustworthy:** the judge must quote the source verbatim, and the quote is checked; each source is judged only on its own part of a shared sentence; abstract-only evidence is capped at medium confidence; the AI never supplies a paper (repairs come only from index results, each with a verified quote); a rewrite that adds a number the quote lacks is refused.
- **Deterministic where it can be:** existence, metadata, retractions and citation linking use no LLM at all.

### Challenges I ran into
- **Outages that look like fabrication.** A timed-out search looks exactly like "this paper doesn't exist". I built outage tracking so that a reference is only called *not found* when Crossref and at least one other index actually answered; otherwise it's *couldn't check*.
- **PDFs.** Hanging indents disappear, words and DOIs break across lines, and "van Vliet" starts with a lowercase letter. Each case got a real-PDF test.
- **Judging the right claim.** In "X (Hviid, 2019), but Y (Cooper, 2006)", judging Cooper on the whole sentence made a correct citation look partly supported. I now split each sentence into per-source parts in code.
- **Free-tier limits.** 512 MB RAM means no local models on the host, and Gemini Flash allows 20 free requests a day. I measured the backup models (3 cold-cache runs each) and put the most reliable one with a 500/day quota first.

### Accomplishments I'm proud of
- **92.5% source-verdict accuracy** on 53 references: all 28 real papers passed with no false flag, and every fabricated reference was caught (5 of 5). Reported honestly as a development-set figure (the untouched split scored 76.9% before matcher fixes).
- An AI system that **abstains instead of bluffing**: *No access*, *Needs review* and *Couldn't check* are first-class verdicts.
- 262 unit tests, CI on every push, and a decision log explaining the trade-offs.

### What I learned
Trust comes from showing the evidence, not from a score. The most valuable feature turned out to be the plainest: putting the essay's sentence next to the paper's own words.

### What's next
A human-labelled claim-support benchmark, a class view that summarises a whole class's citation problems, library-proxy access for paywalled full text, and a browser extension that checks citations as students write.

### Accuracy and limits (disclosure)
Source verdicts: 92.5% accuracy, precision and recall 0.933, on 53 unique references (real, detail-corrupted, fabricated, books and reports). Claim-support accuracy is not yet benchmarked: the support labels are auto-generated and not human-checked. The hosted demo runs on 512 MB, so live checks use Gemini without the local NLI model; samples were recorded with the full pipeline, and the report says which ran. Paywalled papers are judged on their abstract only, and labelled so. Built with AI coding assistance (Claude); design decisions, testing and review are mine.

### Built with
Python, FastAPI, Server-Sent Events, SQLite, PyMuPDF, python-docx, rapidfuzz, PyTorch, Hugging Face Transformers, sentence-transformers, Google Gemini API, Crossref, OpenAlex, Semantic Scholar, Europe PMC, Unpaywall, Next.js, React, TypeScript, Tailwind CSS, Motion, Vercel, Render, GitHub Actions.

### Links
- Live demo: https://verity-bay-two.vercel.app
- Source: https://github.com/Madhavan20906/Verity
- Video: https://youtu.be/hUe14QHnJ-s

### Screenshots to upload
`docs/screenshots/`: `contradiction.png` (lead image), `report.png`, `repair.png`, `landing.png`, `phone.png`, `eval.png`.
