"use client";
import { useState } from "react";
import { VerdictBadge } from "./VerdictBadge";
import { VERDICT_UI, worstVerdict, VERDICT_BORDER_COLOR } from "@/lib/verdicts";
import type { CitationResult, SourceVerdict, SupportVerdict } from "@/lib/types";

interface Props {
  result: CitationResult;
  index: number;
}

export function CitationCard({ result, index }: Props) {
  const [open, setOpen] = useState(index === 0);
  const { ref, match, source_verdict, support, retraction, claims } = result;

  const supportVerdicts = support.map(s => s.verdict as SupportVerdict);
  const allVerdicts: (SourceVerdict | SupportVerdict)[] = [source_verdict, ...supportVerdicts];
  const worst = worstVerdict(allVerdicts);

  const title = ref.title ?? ref.raw.slice(0, 100);
  const authors = ref.authors.slice(0, 3).join(", ") + (ref.authors.length > 3 ? " et al." : "");
  const year = ref.year ? ` (${ref.year})` : "";
  const borderCls = worst ? (VERDICT_BORDER_COLOR[worst] ?? "border-l-border") : "border-l-border";

  return (
    <div className={`rounded-2xl bg-surface border border-border border-l-4 ${borderCls} overflow-hidden transition-all duration-200 hover:border-border-hi`}>
      {/* Header */}
      <button
        className="w-full text-left px-5 py-4"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span className="text-[10px] font-mono text-text-dim bg-surface-hi px-1.5 py-0.5 rounded">{ref.ref_id}</span>
              {worst && <VerdictBadge verdict={worst} size="sm" />}
              {retraction && (
                <span className="inline-flex items-center gap-1 rounded-md bg-retracted-dim border border-retracted/25 px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase text-retracted">
                  <span className="w-1.5 h-1.5 rounded-full bg-retracted" />
                  Retracted
                </span>
              )}
            </div>
            <div className="text-sm font-semibold text-text-primary line-clamp-2 leading-snug">{title}</div>
            {(authors || year) && (
              <div className="text-xs text-text-secondary mt-1">{authors}{year}</div>
            )}
          </div>
          <svg
            className={`mt-0.5 shrink-0 text-text-dim transition-transform duration-200 ${open ? "rotate-180" : ""}`}
            width="16" height="16" viewBox="0 0 16 16" fill="none"
          >
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
      </button>

      {/* Expanded detail */}
      {open && (
        <div className="border-t border-border px-5 py-4 space-y-5 text-sm animate-fade-in">
          {/* Source verdict */}
          <section>
            <div className="text-[10px] font-bold text-text-dim uppercase tracking-[0.15em] mb-2">Source check</div>
            <div className="flex items-center gap-2 flex-wrap">
              <VerdictBadge verdict={source_verdict} />
              {match?.url && (
                <a
                  href={match.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-indigo hover:text-indigo-hi underline underline-offset-2 transition-colors"
                >
                  {match.source}: {match.title.slice(0, 60)}{match.title.length > 60 ? "…" : ""}
                </a>
              )}
            </div>
            {match && Object.keys(match.field_diffs).length > 0 && (
              <div className="mt-3 rounded-xl bg-partial-dim border border-partial/20 p-3 text-xs space-y-1.5">
                <div className="font-semibold text-partial">Differences found</div>
                {Object.entries(match.field_diffs).map(([field, [written, found]]) => (
                  <div key={field} className="text-text-secondary">
                    <span className="font-medium capitalize text-text-primary">{field}: </span>
                    <span className="line-through opacity-60">{written ?? "—"}</span>
                    <span className="mx-1.5 text-text-dim">→</span>
                    <span className="text-text-primary">{found ?? "—"}</span>
                  </div>
                ))}
              </div>
            )}
            {retraction && (
              <div className="mt-3 rounded-xl bg-retracted-dim border border-retracted/20 p-3 text-xs text-retracted">
                <span className="font-semibold">Retraction notice: </span>
                {String(retraction.type ?? "Retracted")}.
                {!!retraction.url && (
                  <a href={String(retraction.url)} target="_blank" rel="noopener noreferrer" className="ml-1 underline opacity-80 hover:opacity-100">
                    See notice →
                  </a>
                )}
              </div>
            )}
          </section>

          {/* Support verdicts */}
          {support.length > 0 && (
            <section>
              <div className="text-[10px] font-bold text-text-dim uppercase tracking-[0.15em] mb-2">Claim support</div>
              <div className="space-y-3">
                {support.map((s, i) => (
                  <div key={s.claim_id} className="rounded-xl bg-surface-hi border border-border p-4">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <VerdictBadge verdict={s.verdict} size="sm" />
                      <span className="text-xs text-text-dim">{s.confidence} confidence</span>
                    </div>
                    {claims[i] && (
                      <p className="text-xs text-text-secondary italic mb-3 leading-relaxed">
                        &ldquo;{claims[i].text.slice(0, 200)}{claims[i].text.length > 200 ? "…" : ""}&rdquo;
                      </p>
                    )}
                    {s.evidence?.quote && (
                      <blockquote className="border-l-2 border-indigo/40 pl-3 text-xs text-text-dim italic leading-relaxed">
                        <span className="block text-[10px] font-bold tracking-widest uppercase mb-1 not-italic text-text-dim/70">
                          Evidence
                        </span>
                        {s.evidence.quote.slice(0, 300)}{s.evidence.quote.length > 300 ? "…" : ""}
                      </blockquote>
                    )}
                    {s.explanation && (
                      <p className="mt-2 text-xs text-text-secondary">{s.explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Reference metadata */}
          <section className="text-xs text-text-dim border-t border-border pt-3 space-y-1">
            {ref.doi && (
              <div>
                <span className="font-medium text-text-secondary">DOI: </span>
                <a href={`https://doi.org/${ref.doi}`} target="_blank" rel="noopener noreferrer" className="text-indigo hover:text-indigo-hi underline underline-offset-2">
                  {ref.doi}
                </a>
              </div>
            )}
            {ref.venue && <div><span className="font-medium text-text-secondary">Venue: </span>{ref.venue}</div>}
            <div><span className="font-medium text-text-secondary">Type: </span>{ref.ref_type}</div>
            {match?.score != null && (
              <div><span className="font-medium text-text-secondary">Match score: </span>{(match.score * 100).toFixed(0)}%</div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
