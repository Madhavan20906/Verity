"use client";
import { useEffect, useState } from "react";
import { getEval } from "@/lib/api";

export default function EvalPage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    getEval().then(setData);
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-4 py-16">
      <nav className="mb-10">
        <a href="/" className="text-sm text-ink-muted hover:text-ink">← Back</a>
      </nav>
      <h1 className="font-display text-4xl font-semibold">Evaluation</h1>
      <p className="mt-4 text-ink-muted">
        Real benchmark results on a held-out test split. Numbers are reported truthfully — no cherry-picking.
      </p>
      {!data ? (
        <p className="mt-10 text-ink-muted">Benchmark not yet run. Results will appear here after Phase 3.</p>
      ) : (
        <pre className="mt-8 rounded-xl bg-ink/5 p-4 text-xs overflow-auto">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </main>
  );
}
