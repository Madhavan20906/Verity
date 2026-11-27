"use client";
import { use, useEffect, useState } from "react";
import { getJob } from "@/lib/api";
import { jobEventsUrl } from "@/lib/api";
import { subscribeToJob } from "@/lib/sse";
import type { Job, SSEEvent } from "@/lib/types";

export default function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [job, setJob] = useState<Job | null>(null);
  const [progress, setProgress] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    getJob(id).then(setJob);
    const unsub = subscribeToJob(
      jobEventsUrl(id),
      (e: SSEEvent) => {
        if (e.type === "citation.done") {
          setProgress(`Checking citations…`);
        }
        if (e.type === "job.completed") {
          getJob(id).then(setJob);
          setDone(true);
        }
      },
      () => setDone(true),
      () => {}
    );
    return unsub;
  }, [id]);

  if (!job) return <div className="p-10 text-ink-muted">Loading…</div>;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <nav className="mb-6">
        <a href="/" className="text-sm text-ink-muted hover:text-ink">← New check</a>
      </nav>
      {!done && (
        <div className="mb-6 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-700">
          {progress || "Starting…"}
        </div>
      )}
      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 rounded-2xl border border-ink/10 bg-white p-6">
          <h2 className="font-display text-lg font-semibold mb-4">Essay</h2>
          <p className="text-sm text-ink-muted">Essay view coming in Phase 4.</p>
        </div>
        <div className="lg:col-span-2 space-y-4">
          <h2 className="font-display text-lg font-semibold">Citations ({job.results.length})</h2>
          {job.results.map((r) => (
            <div key={r.ref.ref_id} className="rounded-xl border border-ink/10 bg-white p-4">
              <div className="text-xs font-mono text-ink-muted">{r.ref.ref_id}</div>
              <div className="mt-1 text-sm font-medium line-clamp-2">{r.ref.title ?? r.ref.raw}</div>
              <div className="mt-2 text-xs font-semibold" style={{ color: r.source_verdict === "VERIFIED" ? "#16a34a" : "#dc2626" }}>
                {r.source_verdict}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
