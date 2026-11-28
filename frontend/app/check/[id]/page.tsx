"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { getJob, jobEventsUrl } from "@/lib/api";
import { subscribeToJob } from "@/lib/sse";
import type { Job, CitationResult } from "@/lib/types";
import { CitationCard } from "@/components/CitationCard";
import { SummaryBar } from "@/components/SummaryBar";

const PIPELINE_STAGES = [
  { id: "ingest",   label: "Parsing" },
  { id: "resolve",  label: "Resolving" },
  { id: "evidence", label: "Evidence" },
  { id: "nli",      label: "NLI" },
  { id: "done",     label: "Done" },
] as const;

type StageId = (typeof PIPELINE_STAGES)[number]["id"];

const EVENT_TO_STAGE: Record<string, StageId> = {
  "job.started":       "ingest",
  "ingest.done":       "ingest",
  "refs.parsed":       "resolve",
  "claims.linked":     "resolve",
  "citation.resolved": "evidence",
  "citation.done":     "nli",
  "job.completed":     "done",
};

export default function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [job, setJob]           = useState<Job | null>(null);
  const [stage, setStage]       = useState<StageId>("ingest");
  const [stageMsg, setStageMsg] = useState("Starting pipeline…");
  const [resolved, setResolved] = useState(0);
  const [total, setTotal]       = useState(0);
  const [done, setDone]         = useState(false);
  const [err, setErr]           = useState<string | null>(null);

  useEffect(() => {
    getJob(id).then((j: Job) => {
      setJob(j);
      if (j.status === "completed" || j.status === "error") { setDone(true); setStage("done"); }
    }).catch(() => setErr("Job not found or expired."));

    const unsub = subscribeToJob(
      jobEventsUrl(id),
      (e) => {
        const s = EVENT_TO_STAGE[e.type];
        if (s) setStage(s);
        if (e.type === "refs.parsed") {
          const count = (e.data as { count: number }).count ?? 0;
          setTotal(count);
          setStageMsg(`${count} references found — resolving sources…`);
        }
        if (e.type === "citation.resolved") setResolved(r => r + 1);
        if (e.type === "citation.done") setStageMsg("Running NLI checks…");
        if (e.type === "job.error") setErr((e.data as { message: string }).message);
        if (e.type === "job.completed" || e.type === "job.error") {
          getJob(id).then((j: Job) => { setJob(j); setDone(true); setStage("done"); });
        }
      },
      () => setDone(true),
      () => {},
    );
    return unsub;
  }, [id]);

  const pct = total > 0 ? Math.min(99, Math.round((resolved / total) * 95)) : null;
  const currentStageIdx = PIPELINE_STAGES.findIndex(s => s.id === stage);

  return (
    <div className="min-h-screen bg-bg">
      {/* NAV */}
      <nav className="sticky top-0 z-50 border-b border-border/60 bg-bg/90 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-7 h-7 rounded-lg bg-indigo flex items-center justify-center">
              <span className="text-white font-extrabold text-xs">V</span>
            </div>
            <span className="font-bold text-text-primary tracking-tight">Verity</span>
          </Link>
          <span className="text-border">|</span>
          <Link href="/" className="text-sm text-text-secondary hover:text-text-primary transition-colors flex items-center gap-1">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            New check
          </Link>
          {job && (
            <div className="ml-auto text-xs text-text-dim">
              {job.words > 0 && `${job.words.toLocaleString()} words · `}
              {job.results.length > 0 && `${job.results.length} references`}
            </div>
          )}
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 py-8 relative z-10">
        {/* PIPELINE PROGRESS */}
        {!done && (
          <div className="mb-8 rounded-2xl bg-surface border border-border p-6 animate-fade-in">
            {/* Stage dots */}
            <div className="flex items-center gap-0 mb-6 overflow-x-auto">
              {PIPELINE_STAGES.map((s, i) => {
                const isActive  = i === currentStageIdx;
                const isDone    = i < currentStageIdx;
                const isLast    = i === PIPELINE_STAGES.length - 1;
                return (
                  <div key={s.id} className="flex items-center flex-shrink-0">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border transition-all duration-300 ${
                        isDone  ? "bg-verified border-verified text-white" :
                        isActive ? "bg-indigo border-indigo text-white animate-pulse-slow" :
                                   "bg-surface-hi border-border text-text-dim"
                      }`}>
                        {isDone ? "✓" : i + 1}
                      </div>
                      <span className={`text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${
                        isActive ? "text-indigo" : isDone ? "text-verified" : "text-text-dim"
                      }`}>{s.label}</span>
                    </div>
                    {!isLast && (
                      <div className={`w-10 sm:w-16 h-[2px] mx-1 mb-5 rounded-full transition-all duration-500 ${
                        isDone ? "bg-verified" : "bg-border"
                      }`} />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Progress message + bar */}
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-text-secondary">{stageMsg}</span>
              {pct != null && (
                <span className="font-mono text-text-dim">{resolved} / {total}</span>
              )}
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface-hi overflow-hidden">
              <div
                className="h-full bg-indigo rounded-full progress-fill"
                style={{ width: pct != null ? `${pct}%` : "15%" }}
              />
            </div>
          </div>
        )}

        {/* ERROR */}
        {err && (
          <div className="mb-6 rounded-xl bg-contradicted-dim border border-contradicted/30 px-4 py-3 text-sm text-contradicted animate-fade-in">
            {err}
          </div>
        )}

        {/* Done — summary + cards */}
        {job && done && job.summary.total > 0 && (
          <SummaryBar summary={job.summary} />
        )}

        {job && job.results.length > 0 && (
          <div className="space-y-3">
            {job.results.map((r: CitationResult, i: number) => (
              <CitationCard key={r.ref.ref_id} result={r} index={i} />
            ))}
          </div>
        )}

        {/* In-progress partial results */}
        {!done && job && job.results.length > 0 && (
          <div className="mt-6">
            <p className="text-xs text-text-dim mb-3 uppercase tracking-widest font-semibold">Results so far</p>
            <div className="space-y-3">
              {job.results.map((r: CitationResult, i: number) => (
                <CitationCard key={r.ref.ref_id} result={r} index={i} />
              ))}
            </div>
          </div>
        )}

        {/* Empty state */}
        {done && job && job.results.length === 0 && !err && (
          <div className="rounded-2xl border border-border bg-surface p-12 text-center">
            <div className="w-14 h-14 rounded-full bg-surface-hi flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-text-dim" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z" />
              </svg>
            </div>
            <p className="text-text-secondary text-sm">No references found.</p>
            <p className="text-text-dim text-xs mt-1">Make sure your essay includes a reference list at the end.</p>
            <Link href="/" className="inline-flex items-center gap-1.5 mt-5 px-5 py-2.5 rounded-xl bg-indigo text-white text-sm font-semibold hover:bg-indigo-hi transition-colors shadow-indigo">
              Try again
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
