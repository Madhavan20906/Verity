// Single source of truth for how each verdict looks and reads. Components never hardcode verdict colours or labels.
import type { Confidence, JobSummary, SourceVerdict, SupportVerdict } from "./types";

export type Verdict = SourceVerdict | SupportVerdict;
export type MarkKind = "tick" | "query" | "caret" | "notequal" | "bracket" | "hollow" | "stamp";
export type UnderlineVariant = "solid" | "dotted" | "wavy" | "double" | "dashed" | "pending";

export interface VerdictStyle {
  label: string;
  /** CSS custom property holding the verdict pigment (RGB triplet). */
  token: string;
  mark: MarkKind;
  underline: UnderlineVariant;
  /** Lower is more serious. */
  severity: number;
  /** What the verdict means, in calm plain language. */
  description: string;
  /** Student mode: what to do about it. Null when nothing needs doing. */
  fix: string | null;
}

export const VERDICTS: Record<Verdict, VerdictStyle> = {
  NOT_FOUND: {
    label: "Not found", token: "--v-notfound", mark: "query", underline: "wavy", severity: 0,
    description: "Not found in Crossref, OpenAlex or Semantic Scholar.",
    fix: "Check the title and authors against the original. If you can’t find the paper yourself, replace it with a source you have read.",
  },
  RETRACTED: {
    label: "Retracted", token: "--v-retracted", mark: "stamp", underline: "double", severity: 1,
    description: "The source exists, but its publisher has retracted it.",
    fix: "Don’t rely on a retracted paper. Cite it only to discuss the retraction, and say so in the sentence.",
  },
  CONTRADICTED: {
    label: "Contradicted", token: "--v-contradicted", mark: "notequal", underline: "double", severity: 2,
    description: "The source says something different from the claim.",
    fix: "The source points the other way. Rewrite the sentence, or cite a source that supports it.",
  },
  METADATA_MISMATCH: {
    label: "Details differ", token: "--v-mismatch", mark: "caret", underline: "dotted", severity: 3,
    description: "The source exists, but some details in the reference differ from the published record.",
    fix: "Copy the corrected details below into your reference list.",
  },
  UNSUPPORTED: {
    label: "Unsupported", token: "--v-unsupported", mark: "query", underline: "wavy", severity: 4,
    description: "The text Verity could read doesn’t establish this claim.",
    fix: "Reread the source. Narrow the sentence to what it actually shows, or find a source that supports it.",
  },
  PARTIAL: {
    label: "Partly supported", token: "--v-partial", mark: "caret", underline: "dotted", severity: 5,
    description: "The source supports part of the claim, not all of it.",
    fix: "Qualify the sentence so it matches what the source covers.",
  },
  NEEDS_REVIEW: {
    label: "Needs review", token: "--v-review", mark: "bracket", underline: "dashed", severity: 6,
    description: "The signals disagree, so a person should read this one.",
    fix: "Reread the passage around the quote below before you rely on it.",
  },
  COULD_NOT_CHECK: {
    label: "Couldn’t check", token: "--v-review", mark: "bracket", underline: "dashed", severity: 6.5,
    description: "A service Verity relies on was unavailable, so this reference wasn’t checked. It says nothing about the source.",
    fix: "Run the check again later, or look the source up yourself.",
  },
  NO_ACCESS: {
    label: "No access", token: "--v-muted", mark: "hollow", underline: "dashed", severity: 7,
    description: "Verity couldn’t read the source text, so it can’t judge the claim.",
    fix: "Make sure you have read this source yourself; Verity can’t check it for you.",
  },
  UNVERIFIABLE_TYPE: {
    label: "Not indexed", token: "--v-muted", mark: "hollow", underline: "dashed", severity: 8,
    description: "A book, report or web page, which scholarly indexes don’t cover reliably.",
    fix: "Make sure you have read this source yourself; Verity can’t check it for you.",
  },
  VERIFIED: {
    label: "Verified", token: "--v-verified", mark: "tick", underline: "solid", severity: 9,
    description: "Found in the index, and the reference details match.",
    fix: null,
  },
  SUPPORTED: {
    label: "Supported", token: "--v-supported", mark: "tick", underline: "solid", severity: 10,
    description: "The source says what the essay says it does.",
    fix: null,
  },
};

export const pigment = (v: Verdict, alpha = 1) => `rgb(var(${VERDICTS[v].token}) / ${alpha})`;

export function worstVerdict(verdicts: Verdict[]): Verdict | null {
  let worst: Verdict | null = null;
  for (const v of verdicts) if (!worst || VERDICTS[v].severity < VERDICTS[worst].severity) worst = v;
  return worst;
}

/** A verdict that needs a person's attention (everything except the clean ones). */
export const isIssue = (v: Verdict | null) => v !== null && VERDICTS[v].severity < 7;

/** Ledger line order and wording; keys are JobSummary fields. */
export const LEDGER: { key: keyof JobSummary; verdict: Verdict; label: string }[] = [
  { key: "verified", verdict: "VERIFIED", label: "verified" },
  { key: "metadata_mismatch", verdict: "METADATA_MISMATCH", label: "details differ" },
  { key: "not_found", verdict: "NOT_FOUND", label: "not found" },
  { key: "retracted", verdict: "RETRACTED", label: "retracted" },
  { key: "unverifiable", verdict: "UNVERIFIABLE_TYPE", label: "not indexed" },
  { key: "could_not_check", verdict: "COULD_NOT_CHECK", label: "couldn’t check" },
  { key: "supported", verdict: "SUPPORTED", label: "supported" },
  { key: "partial", verdict: "PARTIAL", label: "partly supported" },
  { key: "unsupported", verdict: "UNSUPPORTED", label: "unsupported" },
  { key: "contradicted", verdict: "CONTRADICTED", label: "contradicted" },
  { key: "needs_review", verdict: "NEEDS_REVIEW", label: "need review" },
  { key: "no_access", verdict: "NO_ACCESS", label: "no access" },
];

export const CONFIDENCE_TALLY: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };

export const BASIS_LABEL = { full_text: "Full text", abstract_only: "Abstract only", metadata_only: "Metadata only" } as const;

export const SOURCE_NAME = { crossref: "Crossref", openalex: "OpenAlex", semantic_scholar: "Semantic Scholar" } as const;

/** What a verdict means in this report. "Not found" names only the indexes that were up for the whole check. */
export function describeVerdict(v: Verdict, degraded: string[]): string {
  const down = v === "NOT_FOUND" ? ["OpenAlex", "Semantic Scholar"].filter((s) => degraded.includes(s)) : [];
  if (down.length === 0) return VERDICTS[v].description;
  if (down.length === 2) return "Not found in Crossref and at least one other index. OpenAlex and Semantic Scholar were unavailable for part of this check.";
  const up = down[0] === "OpenAlex" ? "Semantic Scholar" : "OpenAlex";
  return `Not found in Crossref or ${up}. ${down[0]} was unavailable for part of this check.`;
}
