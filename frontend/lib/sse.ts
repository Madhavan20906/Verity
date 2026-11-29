import type { SSEEvent } from "./types";

const MAX_RETRIES = 3;

// The API sends named events (`event: citation.done`), which EventSource only delivers to listeners for that name.
export const EVENT_TYPES = [
  "job.started", "ingest.done", "refs.parsed", "claims.linked",
  "citation.resolved", "citation.done", "job.completed", "job.error",
] as const;

/** Subscribe to a job's event stream. Reconnects up to 3 times, resuming from the last event id. */
export function subscribeToJob(
  url: string,
  onEvent: (event: SSEEvent) => void,
  onGiveUp: () => void,
): () => void {
  let lastId = 0;
  let retries = 0;
  let closed = false;
  let es: EventSource | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const handle = (type: string) => (e: MessageEvent<string>) => {
    retries = 0;
    lastId = Number(e.lastEventId) || lastId + 1;
    let data: Record<string, unknown> = {};
    try { data = JSON.parse(e.data) as Record<string, unknown>; } catch { /* keep empty */ }
    onEvent({ id: lastId, type, data });
    if (type === "job.completed" || type === "job.error") stop();
  };

  function connect() {
    if (closed) return;
    es = new EventSource(lastId > 0 ? `${url}?lastEventId=${lastId}` : url);
    for (const t of EVENT_TYPES) es.addEventListener(t, handle(t) as EventListener);
    es.onerror = () => {
      es?.close();
      if (closed) return;
      if (++retries > MAX_RETRIES) { stop(); onGiveUp(); return; }
      timer = setTimeout(connect, 1000 * 2 ** retries);
    };
  }

  function stop() {
    closed = true;
    clearTimeout(timer);
    es?.close();
  }

  connect();
  return stop;
}
