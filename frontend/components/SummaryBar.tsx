import type { JobSummary } from "@/lib/types";

interface Props { summary: JobSummary }

const TILES = [
  { key: "verified",          label: "Verified",     dot: "bg-verified",     text: "text-verified" },
  { key: "not_found",         label: "Not found",    dot: "bg-not-found",    text: "text-not-found" },
  { key: "retracted",         label: "Retracted",    dot: "bg-retracted",    text: "text-retracted" },
  { key: "metadata_mismatch", label: "Partial",      dot: "bg-partial",      text: "text-partial" },
  { key: "contradicted",      label: "Contradicted", dot: "bg-contradicted", text: "text-contradicted" },
  { key: "unsupported",       label: "Unsupported",  dot: "bg-retracted",    text: "text-retracted" },
  { key: "partial",           label: "Partial supp", dot: "bg-partial",      text: "text-partial" },
  { key: "no_access",         label: "No access",    dot: "bg-not-found",    text: "text-not-found" },
  { key: "unverifiable",      label: "Unverifiable", dot: "bg-mismatch",     text: "text-mismatch" },
] as const;

export function SummaryBar({ summary }: Props) {
  const s = summary as unknown as Record<string, number>;
  const tiles = TILES.filter(t => (s[t.key] ?? 0) > 0);
  if (!tiles.length) return null;
  return (
    <div className="rounded-2xl bg-surface border border-border p-5 mb-6">
      <div className="flex items-baseline gap-2 mb-4">
        <span className="text-3xl font-extrabold text-text-primary">{summary.total}</span>
        <span className="text-sm text-text-secondary">references checked</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {tiles.map(({ key, label, dot, text }) => (
          <div
            key={key}
            className="flex items-center gap-2 rounded-xl bg-surface-hi border border-border px-3 py-2"
          >
            <span className={`w-2 h-2 rounded-full ${dot}`} />
            <span className={`text-lg font-bold leading-none ${text}`}>
              {s[key]}
            </span>
            <span className="text-xs text-text-secondary">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
