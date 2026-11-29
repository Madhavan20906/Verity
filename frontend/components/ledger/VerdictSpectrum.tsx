import { pigment, VERDICTS, type Verdict } from "@/lib/verdicts";

/** Thin stacked bar of every reference’s verdict, most serious first, hairlines between segments. */
export function VerdictSpectrum({ verdicts, total }: { verdicts: (Verdict | null)[]; total: number }) {
  const n = Math.max(total, verdicts.length);
  if (!n) return null;
  const sorted = [...verdicts].sort((a, b) => (a ? VERDICTS[a].severity : 99) - (b ? VERDICTS[b].severity : 99));
  return (
    <div className="flex h-1 w-full gap-px overflow-hidden bg-paper" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const v = sorted[i] ?? null;
        return (
          <span
            key={i}
            className="h-full flex-1 transition-colors duration-300"
            style={{ background: v ? pigment(v) : "rgb(var(--rule))" }}
          />
        );
      })}
    </div>
  );
}
