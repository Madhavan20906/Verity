// Turns a job (complete, or still streaming) into what the report view draws.
import type { CitationResult, ClaimSpan, JobSummary, SourceVerdict, SupportResult } from "./types";
import { LEDGER, VERDICTS, worstVerdict, type Verdict } from "./verdicts";
import { locate, toParagraphs, type Paragraph } from "./segments";

export interface LiveRef { ref_id: string; raw: string }
export interface LiveState {
  refs: LiveRef[];
  claims: ClaimSpan[];
  resolved: Record<string, { verdict: SourceVerdict; source: string | null }>;
  done: string[];
  support: Record<string, SupportResult[]>;
}
export const EMPTY_LIVE: LiveState = { refs: [], claims: [], resolved: {}, done: [], support: {} };

export interface ClaimLink { refId: string; source: SourceVerdict | null; support: SupportResult | null }
export interface ClaimView {
  id: string;
  text: string;
  start: number;
  end: number;
  links: ClaimLink[];
  /** Null while any cited reference is still being checked. */
  verdict: Verdict | null;
  verdicts: Verdict[];
}

const refOrder = (id: string) => Number(id.replace(/\D/g, "")) || 0;

export function buildClaims(results: CitationResult[], live: LiveState): ClaimView[] {
  const byId = new Map<string, ClaimView>();
  const add = (c: ClaimSpan, link: ClaimLink) => {
    const view = byId.get(c.claim_id) ?? { id: c.claim_id, text: c.text, start: c.start, end: c.end, links: [], verdict: null, verdicts: [] };
    if (!view.links.some((l) => l.refId === link.refId)) view.links.push(link);
    byId.set(c.claim_id, view);
  };

  if (results.length) {
    for (const r of results)
      for (const c of r.claims)
        add(c, { refId: r.ref.ref_id, source: r.source_verdict, support: r.support.find((s) => s.claim_id === c.claim_id) ?? null });
  } else {
    for (const c of live.claims)
      for (const refId of c.ref_ids) {
        const done = live.done.includes(refId);
        add(c, { refId, source: done ? live.resolved[refId]?.verdict ?? null : null, support: done ? live.support[refId]?.find((s) => s.claim_id === c.claim_id) ?? null : null });
      }
  }

  for (const v of byId.values()) {
    v.links.sort((a, b) => refOrder(a.refId) - refOrder(b.refId));
    v.verdicts = v.links.flatMap((l) => [l.source, l.support?.verdict ?? null].filter((x): x is Verdict => x !== null));
    v.verdict = v.links.every((l) => l.source !== null) ? worstVerdict(v.verdicts) : null;
  }
  return [...byId.values()].sort((a, b) => a.start - b.start);
}

export function slipVerdict(r: CitationResult): Verdict {
  return worstVerdict([r.source_verdict, ...r.support.map((s) => s.verdict)]) ?? r.source_verdict;
}

export function slipVerdicts(r: CitationResult): Verdict[] {
  return [r.source_verdict, ...r.support.map((s) => s.verdict)];
}

/** Results ordered by severity, most serious first; stable by reference number. */
export function bySeverity(results: CitationResult[]): CitationResult[] {
  return [...results].sort((a, b) => VERDICTS[slipVerdict(a)].severity - VERDICTS[slipVerdict(b)].severity || refOrder(a.ref.ref_id) - refOrder(b.ref.ref_id));
}

export const byRefNumber = <T extends { ref_id: string }>(refs: T[]) => [...refs].sort((a, b) => refOrder(a.ref_id) - refOrder(b.ref_id));

export interface Manuscript { title: string | null; paragraphs: Paragraph[]; located: Set<string> }

/** Typesets the body. A short first paragraph without closing punctuation is treated as the title. */
export function buildManuscript(text: string, claims: ClaimView[]): Manuscript {
  const spans: { id: string; start: number; end: number }[] = [];
  for (const c of claims) {
    const at = locate(text, c);
    if (at) spans.push({ id: c.id, ...at });
  }
  let paragraphs = toParagraphs(text, spans);
  let title: string | null = null;
  const first = paragraphs[0];
  if (first && first.segments.length === 1 && !first.segments[0].claimId) {
    const t = first.segments[0].text.trim();
    if (t.length < 140 && !/[.?!:;]$/.test(t)) { title = t; paragraphs = paragraphs.slice(1); }
  }
  return { title, paragraphs, located: new Set(spans.map((s) => s.id)) };
}

export type Counts = Partial<Record<keyof JobSummary, number>>;

/** Ledger counts: the server summary when complete, otherwise a running tally of resolved sources. */
export function ledgerCounts(summary: JobSummary | null, live: LiveState): Counts {
  if (summary && summary.total > 0) return summary;
  const counts: Counts = { total: live.refs.length };
  for (const id of live.done) {
    const v = live.resolved[id]?.verdict;
    const row = LEDGER.find((l) => l.verdict === v);
    if (row) counts[row.key] = (counts[row.key] ?? 0) + 1;
  }
  return counts;
}

/** Human labels for the backend's field_diffs keys (first_author is the lead author only). */
export const FIELD_LABEL: Record<string, string> = { title: "Title", authors: "Authors", first_author: "Lead author", year: "Year", venue: "Journal", doi: "DOI" };
export const fieldLabel = (f: string) => FIELD_LABEL[f] ?? f.replace(/_/g, " ");
/** A field counts as differing if its key, or for authors the lead-author key, is in field_diffs. */
export const fieldDiffers = (diffs: Record<string, unknown>, f: string) => f in diffs || (f === "authors" && "first_author" in diffs);

export function correctedReference(r: CitationResult): string | null {
  const m = r.match;
  if (!m) return null;
  const authors = m.authors.length > 3 ? `${m.authors.slice(0, 3).join(", ")}, et al.` : m.authors.join(", ");
  return [authors && `${authors}`, m.year && `(${m.year}).`, m.title && `${m.title}.`, m.venue && `${m.venue}.`, m.doi && `https://doi.org/${m.doi}`]
    .filter(Boolean)
    .join(" ")
    .replace(/\.\./g, ".");
}
