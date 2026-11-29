"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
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
  verified: "#22C55E", not_found: "#808CA2", retracted: "#FA741A",
  metadata_mismatch: "#F4B32A", unverifiable: "#808CA2",
  supported: "#22C55E", unsupported: "#EF4444", contradicted: "#EF4444",
  partial: "#F4B32A", no_access: "#808CA2",
};

function Metric({ label, value, fmt }: { label: string; value: number; fmt?: string }) {
  const display = fmt === "pct" ? `${(value * 100).toFixed(1)}%` : value.toFixed(3);
  return (
    <div className="rounded-xl border border-border bg-surface p-4 text-center">
      <div className="text-3xl font-bold text-indigo">{display}</div>
      <div className="mt-1 text-xs text-text-secondary">{label}</div>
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
    <main className="mx-auto max-w-4xl px-4 py-16 relative z-10">
      <nav className="mb-10">
        <Link href="/" className="text-sm text-text-secondary hover:text-text-primary transition-colors">← Back</Link>
      </nav>
      <h1 className="text-4xl font-bold text-text-primary">Evaluation</h1>
      <p className="mt-4 text-text-secondary max-w-xl">
        Results on a held-out benchmark of real, fabricated, corrupted, and grey-literature references.
        Numbers are reported as-is — no cherry-picking.
      </p>

      {loading && <p className="mt-10 text-text-secondary text-sm">Loading…</p>}

      {!loading && !data && (
        <div className="mt-10 rounded-xl border border-border bg-surface p-8 text-center text-sm text-text-secondary">
          <p className="font-semibold text-text-primary mb-2">Benchmark not yet run</p>
          <p>Run <code className="rounded bg-surface-hi px-1 py-0.5 text-xs text-text-primary">python scripts/run_benchmark.py</code> in the backend to generate results.</p>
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
            <div className="rounded-xl border border-border bg-surface p-6">
              <h2 className="text-xl font-semibold text-text-primary mb-6">Accuracy by class</h2>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData} margin={{ top: 5, right: 10, bottom: 40, left: 0 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#808CA2" }} angle={-30} textAnchor="end" />
                  <YAxis domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fontSize: 11, fill: "#808CA2" }} />
                  <Tooltip
                    formatter={(v: number) => [`${v}%`, "Accuracy"]}
                    contentStyle={{ background: "#131930", border: "1px solid #232D4A", borderRadius: 8, color: "#C8D0E0" }}
                    labelStyle={{ color: "#C8D0E0" }}
                  />
                  <Bar dataKey="accuracy" radius={[4, 4, 0, 0]}>
                    {chartData.map(d => (
                      <Cell key={d.key} fill={COLORS[d.key] ?? "#808CA2"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {data.notes && (
            <div className="rounded-xl bg-partial-dim border border-partial/30 p-4 text-sm text-partial">
              {data.notes}
            </div>
          )}

          <p className="text-xs text-text-dim">
            Run at: {new Date(data.run_at).toLocaleString()}
          </p>
        </div>
      )}
    </main>
  );
}
