export type SourceVerdict =
  | "VERIFIED"
  | "METADATA_MISMATCH"
  | "NOT_FOUND"
  | "RETRACTED"
  | "UNVERIFIABLE_TYPE"
  | "COULD_NOT_CHECK";

export type SupportVerdict =
  | "SUPPORTED"
  | "PARTIAL"
  | "UNSUPPORTED"
  | "CONTRADICTED"
  | "NO_ACCESS"
  | "NEEDS_REVIEW";

export type Confidence = "high" | "medium" | "low";
export type EvidenceBasis = "full_text" | "abstract_only" | "metadata_only";

export interface ParsedReference {
  ref_id: string;
  raw: string;
  marker: string | null;
  title: string | null;
  authors: string[];
  year: number | null;
  venue: string | null;
  doi: string | null;
  url: string | null;
  ref_type: string;
  parse_confidence: number;
}

export interface ClaimSpan {
  claim_id: string;
  text: string;
  start: number;
  end: number;
  ref_ids: string[];
}

export interface SourceMatch {
  source: "crossref" | "openalex" | "semantic_scholar";
  id: string;
  doi: string | null;
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  url: string;
  score: number;
  field_diffs: Record<string, [string | null, string | null]>;
}

export interface Evidence {
  quote: string;
  location: string;
  basis: EvidenceBasis;
  nli: Record<string, number> | null;
  quote_verified: boolean;
}

export interface SupportResult {
  claim_id: string;
  verdict: SupportVerdict;
  confidence: Confidence;
  evidence: Evidence | null;
  explanation: string;
}

export interface CitationResult {
  ref: ParsedReference;
  claims: ClaimSpan[];
  match: SourceMatch | null;
  source_verdict: SourceVerdict;
  retraction: Record<string, unknown> | null;
  support: SupportResult[];
  reviewed: { decision: "agree" | "override"; note: string | null; reviewed_at: string } | null;
  /** "This DOI belongs to a different paper: …" or "Did you mean: …?" */
  note?: string | null;
}

export interface JobSummary {
  total: number;
  verified: number;
  metadata_mismatch: number;
  not_found: number;
  retracted: number;
  unverifiable: number;
  /** Absent on samples recorded before this verdict existed. */
  could_not_check?: number;
  supported: number;
  partial: number;
  unsupported: number;
  contradicted: number;
  no_access: number;
  needs_review: number;
  uncited: number;
}

export interface Job {
  job_id: string;
  mode: "teacher" | "student";
  status: "queued" | "running" | "completed" | "error";
  created_at: string;
  expires_at: string;
  words: number;
  pages: number;
  summary: JobSummary;
  results: CitationResult[];
  cached: boolean;
  /** Built-in sample number, when the report came from one. */
  sample?: number | null;
  /** Set when a sample was replayed from a saved run (ISO date of that run). */
  recorded_at?: string | null;
  /** Whether that saved run used the local NLI model as well as Gemini. */
  recorded_nli?: boolean | null;
  degraded_sources: string[];
  /** ref_ids listed in the references but never cited in the text. */
  uncited?: string[];
  /** In-text citations that match no listed reference, as written ("(Smith, 2020)", "[7]"). */
  unlisted?: string[];
  error: string | null;
  /** "Read it before you cite it" results by ref_id. */
  repairs?: Record<string, Repair>;
  /** Essay body without the reference list; ClaimSpan offsets index into it. Absent on older jobs. */
  text?: string | null;
}

export interface SSEEvent {
  id: number;
  type: string;
  data: Record<string, unknown>;
}

export interface SampleInfo {
  n: number;
  label: string;
  topic: string;
}

export interface EvalClass {
  n: number;
  correct: number;
  accuracy: number;
}

export interface EvalResults {
  run_at: string;
  total: number;
  source_accuracy: number;
  support_accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  by_class: Record<string, EvalClass>;
  confusion: Record<string, Record<string, number>>;
  notes?: string;
}

export interface LocalReview {
  decision: "agree" | "override";
  note: string | null;
  reviewed_at: string;
}

/** A real paper found for an unfindable citation: from an index response, with a verified quote. */
export interface RepairPaper {
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  doi: string;
  url: string;
  source: "crossref" | "openalex" | "semantic_scholar";
  verdict: "SUPPORTED" | "PARTIAL";
  evidence: Evidence;
  explanation: string;
}

export interface RepairRewrite {
  claim_id: string;
  verdict: string;
  original: string;
  rewrite: string;
  quote: string;
  source_url: string | null;
}

export interface Repair {
  ref_id: string;
  kind: "find" | "rewrite";
  /** ok: suggestions below · none: nothing fits · could_not_check: a service was down. */
  status: "ok" | "none" | "could_not_check";
  message: string;
  papers: RepairPaper[];
  rewrites: RepairRewrite[];
}
