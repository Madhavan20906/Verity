"use client";
import { useEffect, useState } from "react";
import { getEval } from "@/lib/api";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

interface EvalData {
  run_at: string;
  total: number;
  source_accuracy: number;
  support_accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  by_class: Record<string, { n: number; correct: number; accuracy: number }>;
  confusion: Record<string, Record<string, number>>;
  notes?: string;
}

const COLORS: Record<string, string> = {
  verified: "#16a34a", not_found: "#dc2626", retracted: "#7f1d1d",
  metadata_mismatch: "#d97706", unverifiable: "#6b7280",
  supported: "#16a34a", unsupported: "#ea580c", contradicted: "#c026d3",
  partial: "#f59e0b", no_access: "#6b7280",
};

function Metric({ label, value, fmt }: { label: string; value: number; fmt?: string }) {
  const display = fmt === "pct" ? `${(value * 100).toFixed(1)}%` : value.toFixed(3);
  return (
    <div className="rounded-xl border border-ink/10 bg-white p-4 text-center">
      <div className="font-display text-3xl font-semibold text-accent">{display}</div>
      <div className="mt-1 text-xs text-ink-muted">{label}</div>
    </div>
  );
}

export default function EvalPage() {
  const [data, setData] = useState<EvalData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getEval()
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const chartData = data?.by_class
    ? Object.entries(data.by_class).map(([k, v]) => ({
        name: k.replace(/_/g, " "),
        accuracy: Math.round(v.accuracy * 100),
        n: v.n,
        key: k,
      }))
    : [];

  return (
    <main className="mx-auto max-w-4xl px-4 py-16">
      <nav className="mb-10">
        <a href="/" className="text-sm text-ink-muted hover:text-ink transition-colors">← Back</a>
      </nav>
      <h1 className="font-display text-4xl font-semibold">Evaluation</h1>
      <p className="mt-4 text-ink-muted max-w-xl">
        Results on a held-out benchmark of real, fabricated, corrupted, and grey-literature references.
        Numbers are reported as-is — no cherry-picking.
      </p>

      {loading && <p className="mt-10 text-ink-muted text-sm">Loading…</p>}

      {!loading && !data && (
        <div className="mt-10 rounded-xl border border-ink/10 bg-white p-8 text-center text-sm text-ink-muted">
          <p className="font-medium text-ink mb-2">Benchmark not yet run</p>
          <p>Run <code className="rounded bg-ink/5 px-1 py-0.5 text-xs">python scripts/run_benchmark.py</code> in the backend to generate results.</p>
        </div>
      )}

      {data && (
        <div className="mt-10 space-y-10">
          {/* Top metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Metric label="Source accuracy" value={data.source_accuracy} fmt="pct" />
            <Metric label="Support accuracy" value={data.support_accuracy} fmt="pct" />
            <Metric label="F1 score" value={data.f1} />
            <Metric label="References" value={data.total} />
          </div>

          {/* Per-class bar chart */}
          {chartData.length > 0 && (
            <div className="rounded-xl border border-ink/10 bg-white p-6">
              <h2 className="font-display text-xl font-semibold mb-6">Accuracy by class</h2>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData} margin={{ top: 5, right: 10, bottom: 40, left: 0 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" />
                  <YAxis domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => [`${v}%`, "Accuracy"]} />
                  <Bar dataKey="accuracy" radius={[4, 4, 0, 0]}>
                    {chartData.map(d => (
                      <Cell key={d.key} fill={COLORS[d.key] ?? "#6b7280"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {data.notes && (
            <div className="rounded-xl bg-amber-50 border border-amber-100 p-4 text-sm text-amber-800">
              {data.notes}
            </div>
          )}

          <p className="text-xs text-ink-muted">
            Run at: {new Date(data.run_at).toLocaleString()}
          </p>
        </div>
      )}
    </main>
  );
}
