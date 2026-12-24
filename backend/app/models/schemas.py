from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from .verdicts import Confidence, EvidenceBasis, SourceVerdict, SupportVerdict


class ParsedReference(BaseModel):
    ref_id: str
    raw: str
    marker: str | None = None
    title: str | None = None
    authors: list[str] = Field(default_factory=list)
    year: int | None = None
    venue: str | None = None
    doi: str | None = None
    url: str | None = None
    ref_type: Literal[
        "journal", "conference", "preprint", "book", "chapter",
        "web", "report", "thesis", "dataset", "other"
    ] = "other"
    parse_confidence: float = 1.0
    parsed: bool = True  # False when the language model could not read this entry


class ClaimSpan(BaseModel):
    claim_id: str
    text: str
    start: int
    end: int
    ref_ids: list[str]
    link_method: Literal["numeric", "author_year", "llm"] = "numeric"


class SourceMatch(BaseModel):
    source: Literal["crossref", "openalex", "semantic_scholar"]
    id: str
    doi: str | None = None
    title: str
    authors: list[str]
    year: int | None = None
    venue: str | None = None
    url: str
    score: float
    field_diffs: dict[str, tuple[str | None, str | None]] = Field(default_factory=dict)


class Evidence(BaseModel):
    quote: str
    location: str
    basis: EvidenceBasis
    nli: dict[str, float] | None = None
    quote_verified: bool = False


class ReviewState(BaseModel):
    decision: Literal["agree", "override"]
    note: str | None = None
    reviewed_at: str


class SupportResult(BaseModel):
    claim_id: str
    verdict: SupportVerdict
    confidence: Confidence
    evidence: Evidence | None = None
    explanation: str


class CitationResult(BaseModel):
    ref: ParsedReference
    claims: list[ClaimSpan] = Field(default_factory=list)
    match: SourceMatch | None = None
    source_verdict: SourceVerdict
    retraction: dict | None = None
    support: list[SupportResult] = Field(default_factory=list)
    reviewed: ReviewState | None = None
    note: str | None = None  # "This DOI belongs to a different paper: …" / "Did you mean: …?"


class JobSummary(BaseModel):
    total: int = 0
    verified: int = 0
    metadata_mismatch: int = 0
    not_found: int = 0
    retracted: int = 0
    unverifiable: int = 0
    could_not_check: int = 0
    supported: int = 0
    partial: int = 0
    unsupported: int = 0
    contradicted: int = 0
    no_access: int = 0
    needs_review: int = 0
    uncited: int = 0


class Job(BaseModel):
    job_id: str
    mode: Literal["teacher", "student"] = "teacher"
    status: Literal["queued", "running", "completed", "error"] = "queued"
    created_at: str
    expires_at: str
    words: int = 0
    pages: int = 0
    summary: JobSummary = Field(default_factory=JobSummary)
    results: list[CitationResult] = Field(default_factory=list)
    cached: bool = False
    sample: int | None = None
    recorded_at: str | None = None  # set when a built-in sample is replayed from a saved run
    recorded_nli: bool | None = None  # whether that saved run used the local NLI model
    degraded_sources: list[str] = Field(default_factory=list)
    uncited: list[str] = Field(default_factory=list)  # ref_ids listed but never cited in the text
    unlisted: list[str] = Field(default_factory=list)  # in-text citations that match no listed reference
    error: str | None = None
    # "Read it before you cite it" results by ref_id; stored on the job so they expire and delete with it.
    repairs: dict[str, dict] = Field(default_factory=dict)
    # Essay body (reference list removed); ClaimSpan.start/end index into this.
    text: str | None = None
