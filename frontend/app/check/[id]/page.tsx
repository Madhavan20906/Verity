"use client";
import { use, useEffect, useState } from "react";
import { getJob, jobEventsUrl } from "@/lib/api";
import { subscribeToJob } from "@/lib/sse";
import type { Job, CitationResult } from "@/lib/types";
import { CitationCard } from "@/components/CitationCard";
import { SummaryBar } from "@/components/SummaryBar";

const STAGE_LABELS: Record<string, string> = {
  "job.started":       "Starting pipeline…",
  "ingest.done":       "Essay ingested — parsing references…",
  "refs.parsed":       "References parsed — linking claims…",
  "claims.linked":     "Claims linked — resolving sources…",
  "citation.resolved": "Checking sources…",
  "citation.done":     "Checking sources…",
  "job.completed":     "Done!",
  "job.error":         "An error occurred.",
};

export default function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [job, setJob] = useState<Job | null>(null);
  const [stage, setStage] = useState("Starting…");
  const [resolved, setResolved] = useState(0);
  const [total, setTotal] = useState(0);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    getJob(id).then((j: Job) => {
      setJob(j);
      if (j.status === "completed" || j.status === "error") setDone(true);
    }).catch(() => setErr("Job not found."));

    const unsub = subscribeToJob(
      jobEventsUrl(id),
      (e) => {
        const label = STAGE_LABELS[e.type];
        if (label) setStage(label);
        if (e.type === "refs.parsed") setTotal((e.data as { count: number }).count ?? 0);
        if (e.type === "citation.resolved") setResolved(r => r + 1);
        if (e.type === "job.error") setErr((e.data as { message: string }).message);
        if (e.type === "job.completed" || e.type === "job.error") {
          getJob(id).then((j: Job) => { setJob(j); setDone(true); });
        }
      },
      () => setDone(true),
      () => {},
    );
    return unsub;
  }, [id]);

  const pct = total > 0 ? Math.min(100, Math.round((resolved / total) * 100)) : null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <nav className="mb-6 flex items-center justify-between">
        <a href="/" className="text-sm text-ink-muted hover:text-ink transition-colors">← New check</a>
        {job && (
          <span className="text-xs text-ink-muted">
            {job.words > 0 && `${job.words.toLocaleString()} words · `}
            {job.results.length} references
          </span>
        )}
      </nav>

      {/* Progress banner */}
      {!done && (
        <div className="mb-6 rounded-xl bg-blue-50 border border-blue-100 px-4 py-3">
          <div className="flex items-center justify-between text-sm text-blue-800 mb-2">
            <span>{stage}</span>
            {pct != null && <span className="font-mono text-xs">{resolved}/{total}</span>}
          </div>
          <div className="h-1.5 w-full rounded-full bg-blue-200 overflow-hidden">
            <div
              className="h-full bg-blue-600 rounded-full transition-all duration-300"
              style={{ width: pct != null ? `${pct}%` : "30%" }}
            />
          </div>
        </div>
      )}

      {err && (
        <div className="mb-6 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {/* Summary */}
      {job && done && job.summary.total > 0 && (
        <SummaryBar summary={job.summary} />
      )}

      {/* Citation list */}
      {job && job.results.length > 0 && (
        <div className="space-y-3">
          {job.results.map((r: CitationResult, i: number) => (
            <CitationCard key={r.ref.ref_id} result={r} index={i} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {done && job && job.results.length === 0 && !err && (
        <div className="rounded-xl border border-ink/10 bg-white p-10 text-center text-ink-muted">
          <p className="text-sm">No references found. Make sure your essay includes a reference list.</p>
        </div>
      )}
    </main>
  );
}
