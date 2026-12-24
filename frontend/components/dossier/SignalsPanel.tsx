import type { CitationResult } from "@/lib/types";
import { fieldDiffers, fieldLabel } from "@/lib/report";
import { SOURCE_NAME } from "@/lib/verdicts";

const NLI_ROWS = [
  ["entailment", "Entails"],
  ["neutral", "Neutral"],
  ["contradiction", "Contradicts"],
] as const;

/** “Show the working”: the raw signals behind a verdict, collapsed by default. */
export function SignalsPanel({ result, degraded }: { result: CitationResult; degraded: string[] }) {
  const m = result.match;
  const nli = result.support.filter((s) => s.evidence?.nli);
  const fields = m ? (["title", "authors", "year", "venue"] as const) : [];

  return (
    <details className="group border-t border-rule pt-3">
      <summary className="smallcaps flex cursor-pointer list-none items-center gap-2 text-graphite hover:text-ink">
        <span className="inline-block transition-transform duration-200 group-open:rotate-90" aria-hidden="true">›</span>
        Show the working
      </summary>
      <div className="mt-4 space-y-5 text-sm">
        {nli.map((s) => (
          <div key={s.claim_id}>
            <p className="smallcaps mb-2 text-graphite">Entailment model · claim {s.claim_id}</p>
            <dl className="space-y-1.5">
              {NLI_ROWS.map(([k, label]) => {
                const v = s.evidence?.nli?.[k] ?? 0;
                return (
                  <div key={k} className="grid grid-cols-[84px_1fr_44px] items-center gap-2">
                    <dt className="text-graphite">{label}</dt>
                    <dd className="h-[3px] bg-rule" aria-hidden="true"><div className="h-full bg-ink" style={{ width: `${v * 100}%` }} /></dd>
                    <dd className="mono text-right text-xs">{v.toFixed(2)}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ))}

        {m && (
          <div>
            <p className="smallcaps mb-2 text-graphite">Record match · <span className="mono normal-case tracking-normal">{Math.round(m.score * 100)}%</span></p>
            <table className="w-full border-y border-ink text-left text-sm">
              <thead><tr className="border-b border-rule"><th className="py-1 font-medium">Field</th><th className="py-1 text-right font-medium">Result</th></tr></thead>
              <tbody>
                {fields.map((f) => (
                  <tr key={f}>
                    <td className="py-1 text-graphite">{fieldLabel(f)}</td>
                    <td className="py-1 text-right">{fieldDiffers(m.field_diffs, f) ? "differs" : "matches"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div>
          <p className="smallcaps mb-1.5 text-graphite">Sources</p>
          <ul className="space-y-1">
            {m ? (
              <li>✓ Matched in {SOURCE_NAME[m.source]} <span className="mono text-xs text-graphite">{m.id}</span></li>
            ) : (
              <li>{result.source_verdict === "COULD_NOT_CHECK" ? "– Not checked" : "✗ No matching record in the indexes Verity searched"}</li>
            )}
            {degraded.map((d) => <li key={d}>✗ {d} was unavailable during this check</li>)}
          </ul>
          <p className="mt-2 text-xs text-graphite">
            Parsed as <span className="mono">{result.ref.ref_type}</span> · parse confidence <span className="mono">{result.ref.parse_confidence.toFixed(2)}</span>
          </p>
        </div>
      </div>
    </details>
  );
}
