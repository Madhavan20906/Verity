import type { SSEEvent } from "./types";

export function subscribeToJob(
  url: string,
  onEvent: (event: SSEEvent) => void,
  onDone: () => void,
  onError: (err: Event) => void
): () => void {
  let lastId = 0;
  let es: EventSource;

  function connect() {
    const src = lastId > 0 ? `${url}?lastEventId=${lastId}` : url;
    es = new EventSource(src);

    es.onmessage = (e) => {
      const parsed = JSON.parse(e.data) as SSEEvent;
      lastId = parsed.id ?? lastId + 1;
      onEvent(parsed);
      if (parsed.type === "job.completed" || parsed.type === "job.error") {
        es.close();
        onDone();
      }
    };

    es.onerror = (e) => {
      es.close();
      // Auto-reconnect once after 2s on transient errors
      setTimeout(connect, 2000);
      onError(e);
    };
  }

  connect();
  return () => es?.close();
}
