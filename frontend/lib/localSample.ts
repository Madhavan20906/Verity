import type { Job, Repair, SSEEvent } from "./types";

/** Saved sample runs ship with the site (public/samples), so samples open even while the API is asleep.
 * A sample report's id is "sample-<n>"; it lives only in this browser tab. */
type Recording = { recorded_at: string; nli_used?: boolean; events: { type: string; data: Record<string, unknown> }[]; job: Partial<Job> };

const PAUSE: Record<string, number> = { "citation.resolved": 450, "citation.done": 250, "claims.linked": 600, "refs.parsed": 600 };
const cache = new Map<number, Promise<Recording>>();
const replayed = new Set<string>();

export const sampleNumber = (id: string): number | null => (/^sample-(\d+)$/.exec(id) ? Number(id.slice(7)) : null);

function recording(n: number): Promise<Recording> {
  if (!cache.has(n)) {
    cache.set(n, fetch(`/samples/sample${n}.json`).then((r) => {
      if (!r.ok) throw new Error("This sample isn’t available.");
      return r.json() as Promise<Recording>;
    }));
    cache.get(n)!.catch(() => cache.delete(n));
  }
  return cache.get(n)!;
}

export async function getSampleJob(id: string): Promise<Job> {
  const n = sampleNumber(id)!;
  const rec = await recording(n);
  const done = replayed.has(id);
  return {
    results: [], degraded_sources: [], words: 0, pages: 0, ...rec.job,
    job_id: id, mode: "teacher", status: done ? "completed" : "running", sample: n,
    recorded_at: rec.recorded_at, recorded_nli: Boolean(rec.nli_used), cached: false, error: null,
    created_at: rec.recorded_at, expires_at: "", text: rec.job.text ?? null,
  } as Job;
}

/** Plays a saved run at the API's replay pace. Same contract as subscribeToJob. */
export function replaySample(id: string, onEvent: (e: SSEEvent) => void, onGiveUp: () => void): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  recording(sampleNumber(id)!).then((rec) => {
    const step = (i: number) => {
      if (stopped || i >= rec.events.length) return;
      const ev = rec.events[i];
      if (ev.type === "job.completed") replayed.add(id);
      onEvent({ id: i + 1, type: ev.type, data: ev.data });
      timer = setTimeout(() => step(i + 1), PAUSE[ev.type] ?? 200);
    };
    step(0);
  }, () => { if (!stopped) onGiveUp(); });
  return () => { stopped = true; clearTimeout(timer); };
}

export async function getSampleRepair(id: string, refId: string): Promise<Repair> {
  const res = await fetch(`/samples/sample${sampleNumber(id)}_repairs.json`);
  const saved = res.ok ? ((await res.json()) as Record<string, Repair>)[refId] : undefined;
  if (!saved) throw new Error("This suggestion isn’t saved with the sample. Use “Re-run it live” to ask for one.");
  return saved;
}
