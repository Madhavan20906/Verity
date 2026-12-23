import type { EvalResults, Job, Repair, SampleInfo } from "./types";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function detail(res: Response, fallback: string): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (body && typeof body === "object" && "detail" in body && typeof body.detail === "string") return body.detail;
  } catch { /* not JSON */ }
  return fallback;
}

export async function createJob(formData: FormData): Promise<string> {
  const res = await fetch(`${API}/api/jobs`, { method: "POST", body: formData });
  if (!res.ok) throw new Error(await detail(res, "Verity couldn’t start the check."));
  return ((await res.json()) as { job_id: string }).job_id;
}

/** Samples replay a saved run unless `live` asks for a fresh check. */
export async function submitSample(n: number, mode: "teacher" | "student", live = false): Promise<string> {
  const res = await fetch(`${API}/api/samples/${n}/submit?mode=${mode}${live ? "&live=true" : ""}`, { method: "POST" });
  if (!res.ok) throw new Error(await detail(res, "Verity couldn’t open that sample."));
  return ((await res.json()) as { job_id: string }).job_id;
}

/** "Read it before you cite it": run only when the reader asks. */
export async function repairCitation(jobId: string, refId: string): Promise<Repair> {
  const res = await fetch(`${API}/api/jobs/${jobId}/repair/${encodeURIComponent(refId)}`, { method: "POST" });
  if (!res.ok) throw new Error(await detail(res, "Verity couldn’t reach the server. Try again in a moment."));
  return res.json() as Promise<Repair>;
}

export async function getJob(jobId: string): Promise<Job> {
  const res = await fetch(`${API}/api/jobs/${jobId}`);
  if (!res.ok) throw new Error("This report doesn’t exist or has expired.");
  return res.json() as Promise<Job>;
}

export async function deleteJob(jobId: string): Promise<void> {
  const res = await fetch(`${API}/api/jobs/${jobId}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Verity couldn’t delete this report.");
}

/** Null when the benchmark hasn’t been run or the service is unreachable. */
export async function getEval(): Promise<EvalResults | null> {
  try {
    const res = await fetch(`${API}/api/eval`);
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<EvalResults> & { results?: unknown };
    return typeof data.source_accuracy === "number" && typeof data.total === "number" ? (data as EvalResults) : null;
  } catch {
    return null;
  }
}

export async function getSamples(): Promise<SampleInfo[]> {
  const res = await fetch(`${API}/api/samples`);
  if (!res.ok) throw new Error("Samples unavailable");
  return res.json() as Promise<SampleInfo[]>;
}

export const jobEventsUrl = (jobId: string) => `${API}/api/jobs/${jobId}/events`;
