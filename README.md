<div align="center">

# Verity

### Every citation, checked against the source.

**Verity reads an essay the way a careful referee would. It finds every paper the essay cites, checks that the paper is real and correctly described, checks that it hasn't been retracted, then reads the paper to see whether it actually says what the essay claims. Every Supported, Partly supported or Contradicted verdict comes with the quote behind it.**

[![CI](https://github.com/Madhavan20906/Verity/actions/workflows/ci.yml/badge.svg)](https://github.com/Madhavan20906/Verity/actions)
[![Python 3.11+](https://img.shields.io/badge/python-3.11%2B-blue)](https://python.org)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)
[![Tests](https://img.shields.io/badge/unit%20tests-262%20passing-2f6f4f)](#engineering-quality)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**[Live demo](https://verity-bay-two.vercel.app)** · **[Demo video](https://youtu.be/hUe14QHnJ-s)** · **[How it works](#how-it-works)** · **[Evaluation](#evaluation)** · **[Run it yourself](#run-it-yourself)** · Built for **[SLAY HACKS 2026](https://slayy-hacks.devpost.com/)**

<img src="docs/screenshots/contradiction.png" alt="A Verity report: the essay claims Hviid et al. (2019) found MMR raised autism risk by 20%; a drawn thread links that sentence to the paper's own words, a hazard ratio of 0.93, and the verdict Contradicted." width="100%">

<sub>The essay says a 650,000-child study found the MMR vaccine <i>raised</i> autism risk by 20%. Verity found the paper, read it, and drew a line from that sentence to the paper's own words: a hazard ratio of 0.93. <b>Contradicted.</b></sub>

</div>

---

## Contents

- [Judges: the 60-second path](#judges-the-60-second-path)
- [The problem](#the-problem)
- [What Verity does](#what-verity-does)
- [What makes it different](#what-makes-it-different)
- [A tour of the report](#a-tour-of-the-report)
- [How it works](#how-it-works) · [Architecture](#architecture) · [The pipeline, stage by stage](#the-pipeline-stage-by-stage)
- [Verdicts](#verdicts)
- [Evaluation](#evaluation)
- [Responsible AI](#responsible-ai)
- [Engineering quality](#engineering-quality)
- [Tech stack](#tech-stack)
- [Run it yourself](#run-it-yourself) · [API](#api) · [Project structure](#project-structure)
- [Limitations, stated plainly](#limitations-stated-plainly)
- [What's next](#whats-next)

---

## Judges: the 60-second path

No sign-up, no key, nothing to install.

1. Open **[verity-bay-two.vercel.app](https://verity-bay-two.vercel.app)** and press **Check a sample essay**. This is a saved run of the real pipeline, bundled with the site, so it opens in seconds even while the free backend sleeps.
2. Watch the marks land on the essay as each citation resolves. The ledger at the top counts verdicts: *2 verified · 1 details differ · 1 not found · 1 retracted · 1 not indexed · 2 supported · 1 contradicted · 3 no access*.
3. Click **Hviid et al. (2019)**. The essay says the opposite of what the paper found. Read the sentence and the paper's own words side by side.
4. Press **Suggest faithful wording** on that slip. You get a rewrite that says only what the verified quote says, next to the original.
5. Click **Wakefield et al. (1998)** for the retraction stamp and a link to the notice. Then click **Henderson & Okafor (2021)**: the study doesn't exist, and **Find real sources** says plainly that no indexed paper supports that claim. It doesn't invent one.
6. Paste your own essay, or press **Re-run it live** for a fresh check against the live indexes.

> The free backend sleeps after 15 idle minutes. The first live check after a nap takes about a minute while it wakes, and the page says so. Samples never wait: they replay in the browser.

---

## The problem

AI writing tools produce references that *look* right: plausible titles, real-sounding authors, believable journals, sometimes a DOI. Some of those papers don't exist. Others are real, but the sentence citing it says something the paper never said, or the reverse of what it found.

That second failure is the dangerous one. A fabricated reference fails the moment someone searches for it. A real paper cited for a claim it contradicts passes every existence check, and it survives into essays, theses and published work.

A teacher with 30 essays and 15 references each faces 450 lookups. Checking each one properly means finding the paper, opening it, and reading enough to know whether the cited sentence is fair. Nobody has time for that, so in practice nobody does it. The common substitute, AI-text detectors, answers a different question ("did a machine write this?"), answers it unreliably, and is [biased against non-native English writers](https://arxiv.org/abs/2304.02819).

**Verity checks the citations, not the writer.** It answers questions with checkable answers: is this paper real, is it described correctly, has it been retracted, and does it say what the essay claims it says?

---

## What Verity does

For every reference in an essay (pasted text, PDF or Word file), Verity answers four questions and offers one fix:

| | Question | How Verity answers it |
|---|---|---|
| 🔎 | **Does the paper exist?** | Looks it up by DOI, then by title, across **Crossref, OpenAlex and Semantic Scholar** at once, and fuzzy-matches the results. |
| 🧾 | **Is it described correctly?** | Compares title, authors, year, venue and DOI field by field. It shows what differs, catches a real DOI pasted onto an invented paper, and treats a one-year gap on the right paper as a note (online versus print), not a flag. |
| ⛔ | **Has it been retracted?** | Crossref retraction and correction notices (including Retraction Watch data) plus OpenAlex. Full retractions get a stamp; expressions of concern are shown as notices. |
| 📖 | **Does it support the claim?** | Pulls the paper's open-access full text or abstract, finds the passages closest to the claim, scores them with an NLI model, and asks Gemini to judge. **The judge must quote the source, and Verity checks that the quote appears in the source word for word.** No verified quote, no Supported, Partly supported or Contradicted verdict. |
| 🛠️ | **Read it before you cite it** *(on request)* | For a citation that can't be found: real papers from Crossref and OpenAlex that do support the claim, each with a verified quote. For a misstated claim: wording that says only what the source's quote says. Suggestions only. Verity never edits the essay. |

---

## What makes it different

Most citation tools stop at "this DOI resolves". Verity is built on the idea that **a citation is a claim about a paper, and claims need evidence.** These are design decisions, each backed by tests:

**1. Evidence or abstain.** *Supported*, *Partly supported* and *Contradicted* all need a passage found **word for word** in the source. If the AI judge quotes text that isn't in the paper, the verdict becomes *Needs review*, and the report says why. If the paper's text isn't available, the verdict is *No access*, not a guess.

**2. An outage is not an accusation.** If Crossref, or both OpenAlex and Semantic Scholar, fail to answer, the reference is marked *Couldn't check*, never *Not found*. Telling a student their source is fake because a server timed out would be the worst possible bug, so unrelated search hits don't count as an answer, and the report names the service that was down.

**3. It catches the chatbot's favourite trick.** A real DOI attached to an invented paper is a common AI-generated error. Verity notices when the DOI resolves to a *different* paper, ignores it, searches by title, and says: *"This DOI belongs to a different paper: 'Autism Occurrence by MMR Vaccine Status…' (2015)."*

**4. It reads the right part of the sentence.** *"MMR was not associated with autism (Hviid et al., 2019), but homework helps (Cooper et al., 2006)."* Each source is judged only on its own part: the text since the previous citation. Judging Cooper on the vaccine half would be meaningless.

**5. It follows the finding.** *"Cooper et al. (2006) reviewed 60 studies. They found that homework helps."* The finding is in the second sentence, so a claim carries on through up to two follow-on sentences that start with *They / The authors / Their findings…*.

**6. It catches title tricks.** *"Vaccines **are** associated with autism"* versus the real title *"Vaccines are **not** associated with autism"* score 95% similar on fuzzy matching. Verity compares negations and numbers separately, so that reference is flagged.

**7. It accounts for both sides of the reference list.** The report lists in-text citations that match **nothing** in the reference list (*cited but not listed*), and references the essay **never cites** (*listed but never cited*).

**8. It doesn't pretend.** The hosted demo says when a sample is a saved run, when the local NLI model took part, and when a service was down. The benchmark page reports a development-set figure as a development-set figure.

---

## A tour of the report

The report is designed as a **proofreader's marked-up manuscript**, not a dashboard. Teachers already know how to read a marked-up proof; Verity speaks that language.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/report.png" alt="The full report: ledger of verdict counts, the essay with marks in the margin, and the evidence dossier sorted most serious first."></td>
<td width="50%"><img src="docs/screenshots/repair.png" alt="Read it before you cite it: the essay's sentence beside a rewrite that says only what the verified quote says."></td>
</tr>
<tr>
<td><b>The report.</b> Each verdict has its own proofreader's mark and underline style, so the meaning survives grayscale and print. The ledger counts verdicts; the dossier lists findings, most serious first.</td>
<td><b>Read it before you cite it.</b> A faithful rewrite, built only from a quote found word for word in the source, shown beside the original. Copy it, or read the paper.</td>
</tr>
<tr>
<td><img src="docs/screenshots/landing.png" alt="Landing page: Every citation, checked against the source, with an animated specimen report."></td>
<td><img src="docs/screenshots/eval.png" alt="The Methods and results page with the benchmark composition table."></td>
</tr>
<tr>
<td><b>Landing.</b> One sentence of promise, one button, and a specimen report that marks itself up as you watch.</td>
<td><b>/eval.</b> Methods and results, read straight from the latest benchmark run, with its limits printed alongside.</td>
</tr>
</table>

<p align="center"><img src="docs/screenshots/phone.png" alt="The report on a phone: the ledger wraps, and findings open in a bottom sheet." width="300"></p>
<p align="center"><sub>Works down to 390 px: findings open in a bottom sheet.</sub></p>

**Built for the people who'll actually use it:**

- **Live, not batch.** Results stream over Server-Sent Events; marks appear on the essay as each citation resolves.
- **The evidence thread.** Select a claim and a hand-drawn line runs from the sentence to the slip that judges it.
- **Teacher and Student views.** The Student view adds how-to-fix notes to each finding.
- **Reviewer controls.** Agree with or override any verdict and leave a note (kept in your browser). Verity proposes; the human decides.
- **Keyboard first.** `J`/`K` next and previous finding · `Enter` open · `A` agree · `O` override · `F` filter · `/` search the essay · `⌘K`/`Ctrl K` command palette · `?` all shortcuts.
- **Prints as a referee's report.** *Download report* produces a clean printout: the marked manuscript followed by every finding written out, with notes, notices and reviewer decisions.
- **Accessible.** Visible keyboard focus, `prefers-reduced-motion` respected, 44 colour pairs checked for contrast in CI, verdicts never shown by colour alone.

---

## How it works

### Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser · Next.js 15 on Vercel"]
        UI["Annotated manuscript<br/>ledger · dossier · thread"]
        Replay["Sample replay<br/>(bundled recordings)"]
    end

    subgraph API["FastAPI on Render"]
        Routes["REST + SSE<br/>rate limits · security headers"]
        Pipe["Pipeline<br/>(background task)"]
        DB[("SQLite<br/>jobs · events · cache<br/>24 h expiry")]
    end

    subgraph Sources["Scholarly record"]
        CR[Crossref]
        OA[OpenAlex]
        S2[Semantic Scholar]
        EPMC[Europe PMC]
        UPW[Unpaywall]
    end

    subgraph AI["Models"]
        GEM["Gemini<br/>3.5 Flash-Lite → 3.1 Flash-Lite → Flash"]
        NLI["DeBERTa-v3 NLI<br/>+ bge-small embeddings<br/>(full pipeline only)"]
    end

    UI -- "POST essay" --> Routes
    Routes -- "SSE events" --> UI
    Routes --> Pipe
    Pipe <--> DB
    Pipe --> CR & OA & S2 & EPMC & UPW
    Pipe --> GEM
    Pipe --> NLI
```

A check is a background task. Every step appends an event to SQLite and the browser follows along over SSE (`job.started → ingest.done → refs.parsed → claims.linked → citation.resolved → citation.done → job.completed`), so a dropped connection resumes from the last event id instead of starting again.

### The pipeline, stage by stage

```mermaid
flowchart TD
    A["1 · Ingest<br/>PDF · DOCX · text"] --> B["2 · Find the reference list"]
    B --> C["3 · Split and parse references<br/>Gemini, regex fallback"]
    C --> D["4 · Link claims to references<br/>deterministic"]
    D --> E["5 · Resolve each source<br/>DOI → title search ×3 indexes"]
    E --> F["6 · Retraction check"]
    F --> G["7 · Retrieve evidence<br/>OA full text → abstract"]
    G --> H["8 · Judge support<br/>NLI + Gemini + quote check"]
    H --> I["9 · Aggregate → report"]
    E -.->|not found / misstated| R["Read it before you cite it<br/>(on request)"]
```

<details open>
<summary><b>1 · Ingest</b>: turn any file into clean text</summary>

- **PDF** via PyMuPDF (with a character-to-page map), **DOCX** via python-docx, and plain text. Limits: 10 MB, 15,000 words, 80 references.
- PDF text is repaired before anything reads it. Words hyphenated across a line break are rejoined (*achieve-↵ment*), while real compounds keep their hyphen (*self-↵regulated*). DOIs and URLs broken across lines are rejoined (`10.3389/↵fpsyg…`, `https://↵doi.org/…`). Page breaks are joined so a reference list starting at the top of a page is still found.
- Files that aren't really text (scans, binaries) are refused with a plain message, never reported as "no references found". Error messages never leak server paths.
</details>

<details>
<summary><b>2–3 · Find and parse the reference list</b></summary>

- The *References / Bibliography / Works Cited* heading is found by pattern, with a Gemini fallback for unusual layouts.
- Entries are split by numbering (`1.`, `[1]`), blank lines, or hanging indent. PDFs lose the indent, so there a new entry is a line that opens like an author ("Surname, A.") after a line that closed an entry. This includes lowercase particles (*van Vliet*, *de la Cruz*) and accented capitals (*Östlund*, *Ñúñez*).
- Gemini extracts title, authors, year, venue, DOI and type in one batched call, told to **copy, never correct or invent**. If Gemini is down, a regex parser takes over, and references it can't read are marked *couldn't check*, never *not found*.
</details>

<details>
<summary><b>4 · Link claims to references</b>: fully deterministic</summary>

- Recognises numeric `[3]`, `[1–4]`, `[2, 5]`; author-year `(Smith, 2020)`, `(see Smith et al., 2020, p. 4)`, grouped `(A, 2019; B, 2020)`; narrative `Smith and colleagues (2020)`; and MLA `(Smith 45)`.
- Ranges are capped by the length of the reference list, so `[1-20000000]` can't hang the server.
- A claim extends through follow-on sentences (*"They found…"*) up to the next citation or paragraph break.
- In a multi-citation sentence, each source gets its own **part to judge**: the text since the previous citation. For narrative citations it's the text after the name. Ambiguous cases keep the whole sentence.
- Produces the *cited but not listed* and *listed but never cited* lists.
</details>

<details>
<summary><b>5 · Resolve each source</b>: is it real, and is it described correctly?</summary>

- **DOI fast path:** Crossref and OpenAlex. If the DOI's paper is plainly a different paper (title similarity below 0.60, or both title and lead author differ), the DOI is set aside, the note is kept, and Verity searches by title instead.
- **Title search** runs across Crossref, OpenAlex and Semantic Scholar concurrently. Each candidate is scored on **title 55% · authors 20% · year 15% · venue 10%** with `rapidfuzz`:
  - **≥ 0.85** and no field differences → **Verified**
  - **≥ 0.85** with differences, or **0.60–0.85** → **Details differ**, with a field-by-field diff and a *"Did you mean…?"*
  - **< 0.60** → **Not found** (journal articles) or **Not indexed** (books, reports, theses, web pages)
- **Matching that understands citations:** a dropped subtitle still matches; negations and numbers must agree; journal abbreviations match (*N Engl J Med*, *PNAS*); conference short names match (*NeurIPS/NIPS, ICML, ICLR, CVPR, ACL, EMNLP, AAAI*); `2020a` and `2020b` are different papers.
- **Outage rules:** *Not found* requires a readable title, a Crossref answer, and at least one of OpenAlex or Semantic Scholar. Otherwise the reference is *Couldn't check*. Crossref title searches get 20 s and one retry.
</details>

<details>
<summary><b>6 · Retraction check</b></summary>

Crossref `updated-by` / `update-to` relations (which carry Retraction Watch data) and `is-retracted-by`, then OpenAlex `is_retracted`. Only a full retraction or removal earns the **Retracted** stamp. Partial retractions and expressions of concern are shown as notices with their date and a link. A retraction is reported even when the citation's details are wrong.
</details>

<details>
<summary><b>7 · Retrieve evidence</b></summary>

- **Full text first:** OpenAlex's open-access PDF, then Unpaywall's (real PDF links only, not landing pages). **Then the abstract:** OpenAlex, then Europe PMC, then Semantic Scholar.
- Full text is split into sentences and the passages closest to the claim (or to its *part to judge*) are picked: with `bge-small-en-v1.5` embeddings in the full pipeline, or lexical ranking on the 512 MB free host. An abstract is short enough to judge whole.
- Evidence from an abstract alone is capped at **medium confidence**, and the report labels it *abstract only*.
</details>

<details>
<summary><b>8 · Judge support</b>: the heart of Verity</summary>

1. **NLI first.** `cross-encoder/nli-deberta-v3-base` scores each passage against the claim. Confident entailment (≥ 0.60) is accepted without spending a Gemini call.
2. **Gemini judges the rest.** It gets the claim, the **part to judge**, the source's title, authors and year, and the numbered passages. It's told to judge only that source's part, to ignore the citation itself, to watch for correlation presented as causation, changed numbers and overgeneralised populations, and to copy a quote **verbatim**.
3. **The quote is checked.** Every sentence of the judge's quote must appear in the source text. If it doesn't, the verdict becomes *Needs review*. The quote is then widened to the full source sentence, which is what the report shows; if the judge's cut left out a negation (quoting *"associated with autism"* from *"not associated with autism"*), the verdict becomes *Needs review*. A finding with no quote becomes *Needs review*. *Unsupported* is the only verdict that can stand without a quote.
4. **Never accuse on NLI alone.** An NLI "contradiction" with no second opinion becomes *Needs review*.
5. **Resilient:** each Gemini call has a 40 s limit and falls through a chain of models. Answers are cached by prompt for a day, so re-running a sample costs nothing.
</details>

<details>
<summary><b>Read it before you cite it</b>: repair, on request</summary>

- **Not found:** Gemini writes three short search queries from the claim (no names, no years). Crossref and OpenAlex return the candidates. Each candidate goes through the same evidence and judging code, and only papers with a verified supporting quote are shown, at most three. Retracted papers are dropped. **The AI never supplies a paper.**
- **Misstated** (Contradicted, Unsupported, Partly supported): a rewrite that says only what the verified quote says. No verified quote, no rewrite. A rewrite that introduces a number the quote doesn't contain is refused.
- A failed index or Gemini call reads *couldn't check*, never *no papers exist*. Repairs are stored on the report and expire with it.
</details>

---

## Verdicts

**Is the source real and correctly described?**

| Verdict | Meaning |
|---|---|
| ✅ **Verified** | Found; the details match. |
| △ **Details differ** | Found, but the title, authors, year, venue or DOI differ, shown field by field. |
| ? **Not found** | No indexed match. Not proof of fabrication: check by hand. |
| ▭ **Retracted** | The paper has been retracted or removed, with a link to the notice. |
| ○ **Not indexed** | A book, report, thesis or web page: outside the scholarly indexes. |
| ⋯ **Couldn't check** | A service didn't answer, so nothing is claimed about the source. |

**Does the source support the claim?**

| Verdict | Meaning |
|---|---|
| ✅ **Supported** | A passage directly states or clearly entails the claim. *Quote required.* |
| ◐ **Partly supported** | A passage supports part of it; a key element (number, direction, population, scope, causality) differs or is missing. *Quote required.* |
| ≠ **Contradicted** | A passage states the opposite. *Quote required.* |
| ✗ **Unsupported** | The passages are related but don't establish the claim. |
| ○ **No access** | No text available to check. |
| ⚑ **Needs review** | The evidence couldn't be confirmed (for example, a quote not found in the source). A person should look. |

---

## Evaluation

### Source verdicts: benchmark

53 unique references across four classes, from [`backend/benchmark/results/latest.json`](backend/benchmark/results/latest.json) (repeated rows counted once):

| Class | n | Correct | Accuracy |
|---|---|---|---|
| Real papers (should pass) | 28 | 28 | **100%** |
| Fabricated (should be not found) | 5 | 5 | **100%** |
| Wrong details (should be flagged) | 10 | 9 | 90% |
| Books and reports (should be not indexed) | 10 | 7 | 70% |
| **Overall** | **53** | **49** | **92.5%** · precision 0.933 · recall 0.933 |

**Zero real papers falsely flagged; every fabricated reference caught.** We'd rather say this plainly than oversell it:

- This is a **development-set** figure: every item was inspected while fixing matcher bugs. Before those fixes, the untouched dev split scored **76.9%** (2 December 2026).
- A later run with OpenAlex answering every search gave the same 92.5% accuracy but F1 0.903 (two grey-literature items came out *details differ*).
- **Claim support is not in the benchmark yet.** The dataset's support labels were generated automatically and haven't been checked by a person, and we won't publish a number we can't stand behind.

### Claim support: regression essay

A four-citation essay with one of each hard case, run on the **live site** after the final deploy (24 December 2026):

| Citation | What the essay does | Verity |
|---|---|---|
| Taylor et al. (2014) | Drops a "not" from the title and claims the opposite finding | **Details differ** (title) + **Contradicted**, quoting *"vaccinations are not associated with the development of autism"* |
| Quill & Zed (2015) | Invented goldfish study with a real DOI from another paper | **Not found**, with *"This DOI belongs to a different paper…"* |
| Hviid et al. (2019) | Correct claim, sharing a sentence with Cooper | **Verified + Supported** |
| Cooper et al. (2006) | Correct claim, second half of the same sentence | **Verified + Supported** |

Before deploying, the same essay was run **three times on each backup Gemini model with a cold cache**: 3.5 Flash-Lite gave the expected verdicts 3 times out of 3, which is why it now leads the model chain.

```bash
cd backend
python scripts/build_benchmark.py   # builds benchmark/citations.jsonl from OpenAlex
python scripts/run_benchmark.py     # writes benchmark/results/latest.json (shown at /eval)
```

---

## Responsible AI

- **Verification, not accusation.** A flagged citation may be an honest mistake or a gap in the databases. The report says so.
- **No AI-authorship detection,** by design. It's unreliable and biased against non-native writers.
- **No single "integrity score".** A score invites a decision without reading; Verity shows evidence per citation.
- **Humans decide.** Every verdict can be agreed with or overridden. Nothing is automatic.
- **Abstain over guessing.** *No access*, *Needs review* and *Couldn't check* exist so Verity never has to bluff.
- **The AI never supplies a source.** Every paper Verity shows comes from an index response; every quote is checked against the source text.
- **Privacy.** No accounts. Essays and reports are deleted after 24 hours (expired reports are refused at once and swept hourly), or immediately with **Delete my data**. Cached model answers, which can contain sentences from the essay, expire on their own within 24 hours. Nothing is used for training.
- **Fair use of shared free quotas.** 5 checks a minute and 30 a day per connection; repairs separately 10 a minute and 60 a day.

---

## Engineering quality

- **262 unit tests**, no network needed: real PDFs built with PyMuPDF, mocked HTTP transports for every index, outage simulations, matcher edge cases, prompt-format checks, and a test that fails if the copy ever overclaims about quotes.
- **CI on every push:** `ruff`, `mypy`, `pytest`, ESLint, TypeScript, a 44-pair colour-contrast check, segment tests, the production build, and a Docker build.
- **Honest failure modes,** each with tests: index outage → *couldn't check*; Gemini outage → *needs review*; quote not in source → *needs review*; unreadable file → refused; expired report → refused.
- **Security:** CSP and security headers, file size and word limits, per-IP rate limits, no secrets in the repo, API keys sent only in headers and never logged.
- **Decisions are written down** in [DECISIONS.md](DECISIONS.md), including the ones that cost accuracy points in exchange for honesty.

---

## Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Motion |
| **Backend** | Python 3.11+, FastAPI, Server-Sent Events, Pydantic, aiosqlite, slowapi, structlog, tenacity, httpx |
| **Documents** | PyMuPDF (PDF), python-docx (Word), pysbd (sentence splitting) |
| **Matching** | rapidfuzz |
| **AI** | Google Gemini (3.5 Flash-Lite → 3.1 Flash-Lite → Flash), `cross-encoder/nli-deberta-v3-base`, `BAAI/bge-small-en-v1.5` |
| **Scholarly data** | Crossref, OpenAlex, Semantic Scholar, Europe PMC, Unpaywall |
| **Hosting** | Vercel (frontend), Render free tier (backend), GitHub Actions (CI + keep-alive) |

Everything runs on free tiers: no paid service and no card required.

---

## Run it yourself

### Docker (full pipeline, with the NLI model)

```bash
cp .env.example .env          # add GEMINI_API_KEY (free from Google AI Studio)
docker compose up --build     # backend on http://localhost:8000
```

Docker runs the backend; start the frontend as below.

### Local development

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev,ml]"    # drop ml and set LOCAL_MODELS=false for a light install
cp ../.env.example ../.env    # fill in keys
uvicorn app.main:app --reload

# Frontend (new terminal)
cd frontend
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > .env.local
npm run dev                   # http://localhost:3000
```

### Command line (no frontend)

```bash
cd backend
python scripts/verity_check.py samples/sample1_homework.txt
```

### Tests

```bash
cd backend
pytest tests/unit/ -v                           # 262 unit tests, no network
VERITY_INTEGRATION=1 pytest tests/integration/  # end-to-end, needs API keys

cd frontend
npm run lint && npm run typecheck && npm test && npm run contrast && npm run build
```

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | **Yes** | Google AI Studio key (free tier is enough) |
| `GEMINI_MODEL` | No | Comma-separated fallback chain. Default `gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash` |
| `CROSSREF_MAILTO` | Recommended | Crossref's polite pool |
| `OPENALEX_MAILTO` | Recommended | OpenAlex's polite pool |
| `OPENALEX_API_KEY` | No | Free key, 10× the anonymous budget; sent only as an `Authorization: Bearer` header |
| `UNPAYWALL_EMAIL` | Recommended | Open-access PDF lookup (Unpaywall rejects placeholder addresses) |
| `SEMANTIC_SCHOLAR_API_KEY` | No | Without one the public pool often throttles; Verity treats that as an outage, never as "not found" |
| `LOCAL_MODELS` | No | `false` skips torch: lexical passage ranking and Gemini-only judging (for 512 MB hosts) |
| `DATABASE_URL` | No | Default `sqlite+aiosqlite:///./data/verity.db` |
| `NEXT_PUBLIC_API_URL` | Frontend | Backend URL |

### Deploy

- **Frontend → Vercel:** import the repo, root directory `frontend`, set `NEXT_PUBLIC_API_URL`.
- **Backend → Render free tier:** *New → Blueprint* uses [`render.yaml`](render.yaml); enter `GEMINI_API_KEY`. The free host has 512 MB, so it runs with `LOCAL_MODELS=false`. A GitHub Actions keep-alive is scheduled every 10 minutes through judging, though GitHub often runs it hours late, so the first check after the backend sleeps can take about a minute while it wakes.
- **Full pipeline** on any host with about 2 GB RAM using `backend/Dockerfile` (installs the `[ml]` extra).

### Sample essays

Bundled with the frontend as saved runs of the real pipeline, so they replay in the browser without the backend. **Re-run it live** starts a fresh check.

| # | Essay | What it shows |
|---|---|---|
| 4 | **AI chatbot answer:** do vaccines cause autism? | One of every problem: an invented study (Not found), Wakefield 1998 (Retracted, with the 2010 notice), Hviid 2019 cited for the opposite of its finding (Contradicted), Madsen with the wrong year (Details differ), Jain 2015 (Supported), a WHO web page (Not indexed) |
| 1 | Student essay: homework and achievement | 3 Verified (Hattie 2009 with a note: indexed as 2008); 1 book Not indexed; Cooper Partly supported |
| 2 | Clean literature review: metacognition | 5 open-access papers, all Verified and Supported |
| 3 | LLM-generated essay: climate mitigation | 2 real references; 2 fabricated → Not found; an IPCC report listed but never cited |

### API

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/jobs` | Start a check (form: `text` or `file`, `mode=teacher\|student`) → `{job_id}` |
| `GET` | `/api/jobs/{id}` | The report: summary, results, essay text, uncited and unlisted lists |
| `GET` | `/api/jobs/{id}/events` | Server-Sent Events stream; resumes with `?lastEventId=` |
| `DELETE` | `/api/jobs/{id}` | Delete the essay and report now |
| `POST` | `/api/jobs/{id}/repair/{ref_id}` | Read it before you cite it, for one citation |
| `GET` | `/api/samples` · `POST /api/samples/{n}/submit` | Built-in samples (`?live=true` for a fresh run) |
| `GET` | `/api/eval` | Latest benchmark results |
| `GET` | `/api/health` | Status and the active model chain |

### Project structure

```
verity/
├── backend/
│   ├── app/
│   │   ├── api/            FastAPI routes, SSE, middleware (headers, rate limits)
│   │   ├── llm/            Gemini client (timeouts, fallback chain, cache) and prompts
│   │   ├── models/         Pydantic schemas and verdict enums
│   │   ├── pipeline/
│   │   │   ├── ingest.py         PDF/DOCX/text → clean text with a page map
│   │   │   ├── sections.py       find the reference list
│   │   │   ├── parse_refs.py     split and parse references
│   │   │   ├── link_claims.py    citations → claims, parts to judge, cited/listed gaps
│   │   │   ├── resolve/          Crossref, OpenAlex, Semantic Scholar, Europe PMC, matcher, outage tracking
│   │   │   ├── retraction.py     retraction and notice check
│   │   │   ├── evidence.py       open-access full text → abstract → ranked passages
│   │   │   ├── nli.py            DeBERTa NLI scoring
│   │   │   ├── support.py        judge + verbatim quote verification
│   │   │   ├── repair.py         Read it before you cite it
│   │   │   └── orchestrator.py   runs a check, emits events
│   │   ├── store/          SQLite, HTTP and model cache, 24 h expiry sweep
│   │   └── util/           text normalisation, DOI extraction
│   ├── benchmark/          53-reference benchmark and results
│   ├── samples/            4 essays and their recorded runs
│   ├── scripts/            CLI, benchmark, sample recorders
│   └── tests/              262 unit + 3 integration tests
├── frontend/
│   ├── app/                pages: landing, /check/[id], /eval, /about
│   ├── components/         manuscript, marks, ledger, dossier, thread, command palette
│   ├── lib/                API client, SSE, in-browser sample replay, verdict styles
│   └── public/samples/     bundled sample recordings
├── docs/screenshots/
├── .github/workflows/      CI and keep-alive
├── render.yaml · docker-compose.yml
├── DECISIONS.md            architecture decision log
└── THIRD_PARTY.md          licences
```

---

## Limitations, stated plainly

- **Paywalls.** For a paper with no open-access copy, Verity can read only the abstract. It says *abstract only* and caps its confidence, but a finding buried in a paywalled results section can be missed.
- **The hosted demo is the light pipeline.** Free hosting has 512 MB, so live checks on the demo use Gemini without the local NLI model. Samples were recorded with the full pipeline, and the report says which ran.
- **Free-tier quotas.** On a busy day the Gemini free tier can run out. Verity then marks support as *Needs review*; it doesn't guess.
- **Books and grey literature** are patchily indexed, so they're marked *Not indexed* rather than judged.
- **Claim-support accuracy is not yet benchmarked** with human-checked labels (see [Evaluation](#evaluation)).
- **English-language essays** in common citation styles (APA, Harvard, MLA, numeric).

## What's next

- A **human-labelled claim-support benchmark**, so support accuracy can be reported alongside source accuracy.
- **Class view** for teachers: one upload, a whole class's essays, citation problems summarised across them.
- **Institutional access** (library proxies), so paywalled full text can be read where a school has a subscription.
- A **browser extension** that checks a citation in place while a student writes.

---

<div align="center">

**Built by Madhavan P** · 3rd-year CSE, Chennai Institute of Technology · Solo entry for **SLAY HACKS 2026**

*Verity checks citations, not people. Every finding is a starting point for a conversation, not a verdict on a student.*

[MIT License](LICENSE) · [Third-party licences](THIRD_PARTY.md) · [Decision log](DECISIONS.md)

</div>
