"use client";
import { useState } from "react";
import type { Evidence } from "@/lib/types";
import { BASIS_LABEL } from "@/lib/verdicts";

const swept = new Set<string>();

/** The verified quote as a newspaper clipping; the highlighter sweeps across it the first time it opens. */
export function EvidenceClipping({ evidence, sourceUrl, sweepKey }: { evidence: Evidence; sourceUrl: string | null; sweepKey: string }) {
  const [sweep] = useState(() => {
    const first = !swept.has(sweepKey);
    swept.add(sweepKey);
    return first;
  });
  return (
    <figure>
      <div className="clipping bg-paper-sunk px-4 pb-4 pt-5">
        <blockquote className="font-serif text-base italic leading-relaxed text-ink">
          <span className="highlight-sweep" data-sweep={sweep}>“{evidence.quote}”</span>
        </blockquote>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-graphite">
        {evidence.location && <span className="mono">{evidence.location}</span>}
        <span className="mono uppercase tracking-wide">{BASIS_LABEL[evidence.basis]}</span>
        {evidence.quote_verified && <span>Quote found word for word in the source</span>}
        {sourceUrl && (
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-auto font-semibold text-ink underline">
            View source<span aria-hidden="true"> ↗</span><span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </figcaption>
    </figure>
  );
}
