# Verity — Third-Party Services and Libraries

All licenses verified as of 2026-11-27.

## External APIs / Services

| Service | Purpose | License / Terms | URL |
|---|---|---|---|
| Crossref REST API | Metadata lookup, retraction checks | Crossref TDM ToS (free, polite pool) | https://api.crossref.org |
| OpenAlex API | Metadata, OA full-text links, abstracts | CC0 (data); ToS for API | https://openalex.org |
| Semantic Scholar API | Metadata fallback | S2 API ToS (free tier) | https://api.semanticscholar.org |
| Unpaywall API | Open-access PDF links | ToS (free, email required) | https://unpaywall.org/products/api |
| Google Gemini API | Reference parsing, support judgment, query gen | Google AI ToS | https://ai.google.dev |

## Python Libraries (backend)

| Package | Version | License | Purpose |
|---|---|---|---|
| fastapi | ≥0.115 | MIT | HTTP framework |
| pydantic | ≥2.9 | MIT | Schema validation |
| uvicorn | ≥0.32 | BSD-3 | ASGI server |
| httpx | ≥0.28 | BSD-3 | Async HTTP client |
| sse-starlette | ≥2.1 | BSD-3 | SSE responses |
| slowapi | ≥0.1.9 | MIT | Rate limiting |
| PyMuPDF | ≥1.24 | AGPL-3.0 / commercial | PDF parsing (AGPL OK for open-source hackathon) |
| python-docx | ≥1.1 | MIT | DOCX parsing |
| pysbd | ≥0.3.4 | MIT | Sentence splitting |
| rapidfuzz | ≥3.10 | MIT | Fuzzy string matching |
| sentence-transformers | ≥3.3 | Apache-2.0 | bge-small embeddings |
| transformers | ≥4.46 | Apache-2.0 | DeBERTa-v3 NLI |
| torch | ≥2.4 (CPU) | BSD-3 | Model inference |
| google-genai | ≥0.8 | Apache-2.0 | Gemini API client |
| aiosqlite | ≥0.20 | MIT | Async SQLite |
| tenacity | ≥9.0 | Apache-2.0 | Retry logic |
| structlog | ≥24.4 | MIT | Structured logging |

## Models (HuggingFace Hub)

| Model | License | Purpose |
|---|---|---|
| BAAI/bge-small-en-v1.5 | MIT | Semantic embeddings for retrieval |
| cross-encoder/nli-deberta-v3-base | MIT | NLI entailment/contradiction |

## JavaScript / Frontend

| Package | Version | License | Purpose |
|---|---|---|---|
| next | ≥15.0 | MIT | React framework |
| react | ≥19.0 | MIT | UI library |
| typescript | ≥5.6 | Apache-2.0 | Type safety |
| tailwindcss | ≥3.4 | MIT | Utility CSS |
| @shadcn/ui | MIT | Component library |
| lucide-react | ≥0.460 | ISC | Icons |
| recharts | ≥2.13 | MIT | Eval charts |
| fraunces font | OFL-1.1 | Display serif font |

## Data Sources

| Source | License | Usage |
|---|---|---|
| OpenAlex data (CC0) | CC0 1.0 | Benchmark construction (abstracts, metadata) |
| Crossref public data | Crossref ToS | Retraction info, metadata |
| Retraction Watch CSV | License TBD — check at https://retractionwatch.com/the-retraction-watch-database/ | Optional retraction check |

## PyMuPDF Note
PyMuPDF (fitz) is AGPL-3.0. This project is open-source (MIT on application code, AGPL on the PyMuPDF
dependency chain). If PyMuPDF's AGPL is a concern post-hackathon, replace with pdfplumber (MIT) or
pymupdf4llm. For the hackathon submission it is acceptable.
