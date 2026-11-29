"use client";
import type { Counts } from "@/lib/report";
import { LEDGER, pigment, type Verdict } from "@/lib/verdicts";

/** One typographic line of counts, like a journal’s summary of findings. Each count filters the report. */
export function LedgerLine({ counts, filter, onFilter, firstRef, compact = false }: {
  counts: Counts;
  filter: Verdict | null;
  onFilter: (v: Verdict | null) => void;
  firstRef?: React.Ref<HTMLButtonElement>;
  compact?: boolean;
}) {
  const rows = LEDGER.filter((l) => (counts[l.key] ?? 0) > 0);
  return (
    <div className={`flex flex-wrap items-baseline gap-x-1 gap-y-1 ${compact ? "text-sm" : "text-base"}`} role="group" aria-label="Findings; choose one to filter">
      <span className={`mono font-medium text-ink ${compact ? "text-sm" : "text-md"}`}>{counts.total ?? 0}</span>
      <span className="smallcaps mr-1 text-ink">citations</span>
      {rows.map((l, i) => {
        const on = filter === l.verdict;
        return (
          <span key={l.key} className="inline-flex items-baseline">
            <span className="mx-1.5 text-pencil" aria-hidden="true">·</span>
            <button
              ref={i === 0 ? firstRef : undefined}
              type="button"
              aria-pressed={on}
              onClick={() => onFilter(on ? null : l.verdict)}
              className="group inline-flex items-baseline gap-1 rounded-[2px] px-0.5 transition-colors"
              style={{ background: on ? pigment(l.verdict, 0.1) : undefined }}
            >
              <span className="mono font-medium tabular-nums" style={{ color: pigment(l.verdict) }}>{counts[l.key]}</span>
              <span className={`font-serif ${on ? "text-ink underline decoration-1 underline-offset-4" : "text-graphite group-hover:text-ink"}`}>{l.label}</span>
            </button>
          </span>
        );
      })}
      {filter && (
        <button type="button" onClick={() => onFilter(null)} className="btn-ghost ml-2 h-6 text-xs">Clear filter</button>
      )}
    </div>
  );
}
