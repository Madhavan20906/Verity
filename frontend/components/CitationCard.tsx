"use client";
import { useState } from "react";
import { clsx } from "clsx";
import { VerdictBadge } from "./VerdictBadge";
import { VERDICT_UI, worstVerdict } from "@/lib/verdicts";
import type { CitationResult, SourceVerdict, SupportVerdict } from "@/lib/types";

interface Props {
  result: CitationResult;
  index: number;
}

export function CitationCard({ result, index }: Props) {
  const [open, setOpen] = useState(false);
  const { ref, match, source_verdict, support, retraction, claims } = result;

  const supportVerdicts = support.map(s => s.verdict as SupportVerdict);
  const allVerdicts: (SourceVerdict | SupportVerdict)[] = [source_verdict, ...supportVerdicts];
  const worst = worstVerdict(allVerdicts);
  const ui = worst ? VERDICT_UI[worst] : null;

  const title = ref.title ?? ref.raw.slice(0, 100);
  const authors = ref.authors.slice(0, 3).join(", ") + (ref.authors.length > 3 ? " et al." : "");
  const year = ref.year ? ` (${ref.year})` : "";

  return (
    <div
      className={clsx(
        "rounded-xl border bg-white transition-shadow",
        open ? "shadow-md" : "shadow-sm hover:shadow-md",
      )}
      style={{ borderColor: ui ? ui.color + "33" : undefined }}
    >
      {/* Header */}
      <button
        className="w-full text-left p-4"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-mono text-ink-muted">{ref.ref_id}</span>
              {worst && <VerdictBadge verdict={worst} size="sm" />}
              {retraction && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-900/10 px-2 py-0.5 text-xs font-semibold text-red-900">
                  ⊘ Retracted
                </span>
              )}
            </div>
            <div className="text-sm font-medium line-clamp-2 text-ink">{title}</div>
            {(authors || year) && (
              <div className="text-xs text-ink-muted mt-0.5">{authors}{year}</div>
            )}
          </div>
          <svg
            className={clsx("mt-0.5 shrink-0 text-ink-muted transition-transform", open && "rotate-180")}
            width="16" height="16" viewBox="0 0 16 16" fill="none"
          >
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
      </button>

      {/* Expanded detail */}
      {open && (
        <div className="border-t border-ink/5 p-4 space-y-4 text-sm animate-fade-in">
          {/* Source verdict */}
          <section>
            <div className="text-xs font-semibold text-ink-muted uppercase tracking-wide mb-2">Source check</div>
            <div className="flex items-center gap-2 flex-wrap">
              <VerdictBadge verdict={source_verdict} />
              {match && (
                <a
                  href={match.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-accent underline underline-offset-2"
                >
                  {match.source}: {match.title.slice(0, 60)}{match.title.length > 60 ? "…" : ""}
                </a>
              )}
            </div>
            {match && Object.keys(match.field_diffs).length > 0 && (
              <div className="mt-2 rounded-lg bg-amber-50 border border-amber-100 p-3 text-xs space-y-1">
                <div className="font-semibold text-amber-800">Differences found:</div>
                {Object.entries(match.field_diffs).map(([field, [written, found]]) => (
                  <div key={field}>
                    <span className="font-medium capitalize">{field}:</span>{" "}
                    <span className="line-through text-amber-700">{written ?? "—"}</span>{" → "}
                    <span className="text-amber-900">{found ?? "—"}</span>
                  </div>
                ))}
              </div>
            )}
            {retraction && (
              <div className="mt-2 rounded-lg bg-red-50 border border-red-100 p-3 text-xs text-red-800">
                <span className="font-semibold">Retraction notice: </span>
                {retraction.type ?? "Retracted"}.
                {retraction.url && (
                  <a href={retraction.url as string} target="_blank" rel="noopener noreferrer" className="ml-1 underline">
                    See notice
                  </a>
                )}
              </div>
            )}
          </section>

          {/* Support verdicts */}
          {support.length > 0 && (
            <section>
              <div className="text-xs font-semibold text-ink-muted uppercase tracking-wide mb-2">Claim support</div>
              <div className="space-y-3">
                {support.map((s, i) => (
                  <div key={s.claim_id} className="rounded-lg border border-ink/8 bg-paper p-3">
                    <div className="flex items-start gap-2 mb-2">
                      <VerdictBadge verdict={s.verdict} size="sm" />
                      <span className="text-xs text-ink-muted">{s.confidence} confidence</span>
                    </div>
                    {claims[i] && (
                      <div className="text-xs text-ink italic mb-2">
                        &ldquo;{claims[i].text.slice(0, 200)}{claims[i].text.length > 200 ? "…" : ""}&rdquo;
                      </div>
                    )}
                    {s.evidence?.quote && (
                      <blockquote className="border-l-2 pl-3 text-xs text-ink-muted italic"
                        style={{ borderColor: VERDICT_UI[s.verdict]?.color }}>
                        {s.evidence.quote.slice(0, 250)}{s.evidence.quote.length > 250 ? "…" : ""}
                      </blockquote>
                    )}
                    {s.explanation && (
                      <p className="mt-2 text-xs text-ink-muted">{s.explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Reference metadata */}
          <section className="text-xs text-ink-muted border-t border-ink/5 pt-3 space-y-1">
            {ref.doi && (
              <div><span className="font-medium">DOI: </span>
                <a href={`https://doi.org/${ref.doi}`} target="_blank" rel="noopener noreferrer" className="text-accent underline">
                  {ref.doi}
                </a>
              </div>
            )}
            {ref.venue && <div><span className="font-medium">Venue: </span>{ref.venue}</div>}
            <div><span className="font-medium">Type: </span>{ref.ref_type}</div>
            {match?.score != null && (
              <div><span className="font-medium">Match score: </span>{(match.score * 100).toFixed(0)}%</div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
