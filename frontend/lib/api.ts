const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function createJob(formData: FormData): Promise<{ job_id: string }> {
  const res = await fetch(`${API}/api/jobs`, { method: "POST", body: formData });
  if (!res.ok) throw new Error((await res.json())?.detail ?? "Failed to create job");
  return res.json();
}

export async function getJob(jobId: string) {
  const res = await fetch(`${API}/api/jobs/${jobId}`);
  if (!res.ok) throw new Error("Job not found");
  return res.json();
}

export async function deleteJob(jobId: string) {
  await fetch(`${API}/api/jobs/${jobId}`, { method: "DELETE" });
}

export async function getEval() {
  const res = await fetch(`${API}/api/eval`);
  return res.json();
}

export async function getSamples() {
  const res = await fetch(`${API}/api/samples`);
  return res.json();
}

export function jobEventsUrl(jobId: string): string {
  return `${API}/api/jobs/${jobId}/events`;
}
