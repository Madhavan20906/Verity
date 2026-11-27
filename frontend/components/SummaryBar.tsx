import type { JobSummary } from "@/lib/types";

interface Props { summary: JobSummary }

const TILES = [
  { key: "verified",         label: "Verified",         color: "#16a34a" },
  { key: "not_found",        label: "Not found",         color: "#dc2626" },
  { key: "retracted",        label: "Retracted",         color: "#7f1d1d" },
  { key: "metadata_mismatch",label: "Details off",       color: "#d97706" },
  { key: "contradicted",     label: "Contradicted",      color: "#c026d3" },
  { key: "unsupported",      label: "Unsupported",       color: "#ea580c" },
  { key: "partial",          label: "Partial",           color: "#f59e0b" },
  { key: "supported",        label: "Supported",         color: "#16a34a" },
  { key: "no_access",        label: "No access",         color: "#6b7280" },
  { key: "unverifiable",     label: "Unverifiable",      color: "#6b7280" },
] as const;

export function SummaryBar({ summary }: Props) {
  const tiles = TILES.filter(t => (summary as Record<string, number>)[t.key] > 0);
  if (!tiles.length) return null;
  return (
    <div className="flex flex-wrap gap-2 mb-6">
      <div className="w-full flex items-center gap-2 text-xs text-ink-muted mb-1">
        <span className="font-semibold text-ink">{summary.total}</span> references checked
      </div>
      {tiles.map(({ key, label, color }) => (
        <div
          key={key}
          className="flex items-center gap-1.5 rounded-lg border border-ink/10 bg-white px-3 py-1.5 text-xs"
        >
          <span className="font-bold text-base leading-none" style={{ color }}>
            {(summary as Record<string, number>)[key]}
          </span>
          <span className="text-ink-muted">{label}</span>
        </div>
      ))}
    </div>
  );
}
