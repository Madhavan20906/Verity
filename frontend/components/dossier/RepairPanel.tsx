"use client";
import { useState } from "react";
import { VerdictMark } from "@/components/marks/Marks";
import { repairCitation } from "@/lib/api";
import type { CitationResult, Repair, RepairRewrite } from "@/lib/types";
import { VERDICTS, pigment } from "@/lib/verdicts";
import { EvidenceClipping } from "./EvidenceClipping";

const REWRITABLE = new Set(["CONTRADICTED", "UNSUPPORTED", "PARTIAL"]);

export function repairKind(result: CitationResult): Repair["kind"] | null {
  if (result.source_verdict === "NOT_FOUND" && result.claims.length) return "find";
  if (result.support.some((s) => REWRITABLE.has(s.verdict))) return "rewrite";
  return null;
}

const INTRO = {
  find: "Verity can search Crossref and OpenAlex for real papers that back this claim, and quote each one.",
  rewrite: "Verity can suggest wording that says only what the source’s quote says.",
};
const ACTION = { find: "Find real sources", rewrite: "Suggest faithful wording" };
const DONE = { ok: "Suggestions ready.", none: "Search finished: nothing fits.", could_not_check: "Couldn’t check." };
const WORKING = { find: "Searching Crossref and OpenAlex and reading each paper…", rewrite: "Writing a version that sticks to the quote…" };

/** "Read it before you cite it": suggestions only on request. Nothing here edits the essay. */
export function RepairPanel({ jobId, result, saved }: { jobId: string; result: CitationResult; saved: Repair | null }) {
  const kind = repairKind(result);
  const [repair, setRepair] = useState<Repair | null>(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!kind) return null;
  const id = result.ref.ref_id;

  async function run() {
    setBusy(true);
    setError(null);
    try { setRepair(await repairCitation(jobId, id)); }
    catch (e) { setError(e instanceof Error ? e.message : "Verity couldn’t reach the server. Try again in a moment."); }
    finally { setBusy(false); }
  }

  const retry = repair?.status === "could_not_check" || error;
  return (
    <section aria-labelledby={`repair-${id}-h`} className="no-print space-y-3 border-t border-rule pt-4">
      <h4 id={`repair-${id}-h`} className="section-label">Read it before you cite it</h4>

      {!repair && !busy && !error && (
        <>
          <p className="text-sm leading-relaxed text-graphite">{INTRO[kind]}</p>
          <button type="button" className="btn-text text-sm" onClick={run}>{ACTION[kind]}<span aria-hidden="true"> →</span></button>
        </>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {busy ? WORKING[kind] : repair ? DONE[repair.status] : error ? "Something went wrong." : ""}
      </p>

      {busy && (
        <div aria-hidden="true">
          <p className="mb-2 text-sm text-graphite">{WORKING[kind]}</p>
          <div className="skeleton-lines h-[92px]" />
        </div>
      )}

      {!busy && (error || (repair && repair.status !== "ok")) && (
        <div className="border-l-2 pl-3" style={{ borderColor: pigment(repair?.status === "none" ? "UNSUPPORTED" : "COULD_NOT_CHECK") }}>
          <p className="font-serif text-base leading-snug text-ink">{error ?? repair?.message}</p>
          {retry && <button type="button" className="btn-ghost mt-1 -ml-2" onClick={run}>Try again</button>}
        </div>
      )}

      {!busy && repair?.status === "ok" && repair.kind === "find" && (
        <>
          <ol className="space-y-5">
            {repair.papers.map((p) => (
              <li key={p.doi} className="space-y-2">
                <p className="flex items-center gap-2">
                  <VerdictMark verdict={p.verdict} size={14} />
                  <span className="smallcaps" style={{ color: pigment(p.verdict) }}>{VERDICTS[p.verdict].label}</span>
                </p>
                <p className="font-serif text-base leading-snug">
                  <a className="text-ink underline" href={p.url} target="_blank" rel="noopener noreferrer">
                    <cite className="not-italic">{p.title}</cite><span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </p>
                <p className="text-xs text-graphite">
                  {[p.authors.slice(0, 3).join(", ") + (p.authors.length > 3 ? " et al." : ""), p.year, p.venue].filter(Boolean).join(" · ")}
                  {" · "}<span className="mono">doi:{p.doi}</span>
                </p>
                <EvidenceClipping evidence={p.evidence} sourceUrl={null} sweepKey={`repair-${id}-${p.doi}`} />
                {p.explanation && <p className="text-sm leading-relaxed text-graphite">{p.explanation}</p>}
              </li>
            ))}
          </ol>
          {repair.message && <p className="text-sm text-graphite">{repair.message}</p>}
          <p className="text-sm text-graphite">Found by Verity in the indexes, not by the AI. Open each paper and read it before you cite it.</p>
        </>
      )}

      {!busy && repair?.status === "ok" && repair.kind === "rewrite" && repair.rewrites.map((r) => <Rewrite key={r.claim_id} r={r} />)}
    </section>
  );
}

function Rewrite({ r }: { r: RepairRewrite }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr))]">
        <div className="border-l border-rule-strong pl-3">
          <p className="smallcaps mb-1 text-graphite">The essay says</p>
          <p className="font-serif text-base leading-snug text-graphite">{r.original}</p>
        </div>
        <div className="border-l-2 pl-3" style={{ borderColor: pigment("SUPPORTED") }}>
          <p className="smallcaps mb-1" style={{ color: pigment("SUPPORTED") }}>Says only what the source says</p>
          <p className="font-serif text-base leading-snug text-ink">{r.rewrite}</p>
        </div>
      </div>
      <figure className="bg-paper-sunk px-3 py-2.5">
        <figcaption className="smallcaps mb-1 text-graphite">Based on this quote, found word for word</figcaption>
        <blockquote className="font-serif text-sm italic leading-relaxed text-ink">“{r.quote}”</blockquote>
      </figure>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          className="btn-ghost -ml-2"
          onClick={() => {
            void navigator.clipboard?.writeText(r.rewrite).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            });
          }}
        >
          {copied ? "Copied" : "Copy the suggestion"}
        </button>
        {r.source_url && (
          <a className="text-sm font-semibold text-ink underline" href={r.source_url} target="_blank" rel="noopener noreferrer">
            Read the paper<span aria-hidden="true"> ↗</span><span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
        <span className="sr-only" aria-live="polite">{copied ? "Suggestion copied" : ""}</span>
      </div>
      <p className="text-xs text-graphite">Verity never changes your essay. Check the wording against the paper before you use it.</p>
    </div>
  );
}
