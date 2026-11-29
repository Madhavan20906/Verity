// Figures for the results section, typeset like a paper: booktabs tables and a sequential heat grid.
const label = (k: string) => k.replace(/_/g, " ").toLowerCase();

export function BooktabsTable({ head, rows, caption }: { head: string[]; rows: (string | number)[][]; caption: React.ReactNode }) {
  return (
    <figure>
      <figcaption className="mb-3 text-sm text-graphite">{caption}</figcaption>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-y-2 border-ink text-left text-base">
          <thead><tr className="border-b border-ink">{head.map((h, i) => <th key={h} className={`py-2 pr-4 font-semibold ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r[0])} className="border-b border-rule last:border-0">
                {r.map((c, i) => <td key={i} className={`py-2 pr-4 ${i ? "mono text-right text-sm" : "font-serif capitalize"}`}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** Expected (rows) × predicted (columns); ink density shows the count. Paper → ink, never a rainbow. */
export function ConfusionGrid({ confusion, caption }: { confusion: Record<string, Record<string, number>>; caption: React.ReactNode }) {
  const rows = Object.keys(confusion);
  const cols = [...new Set(rows.flatMap((r) => Object.keys(confusion[r])))];
  const max = Math.max(1, ...rows.flatMap((r) => cols.map((c) => confusion[r][c] ?? 0)));
  return (
    <figure>
      <figcaption className="mb-3 text-sm text-graphite">{caption}</figcaption>
      <div className="overflow-x-auto">
        <table className="border-collapse text-sm">
          <thead>
            <tr>
              <th className="smallcaps p-2 text-left text-graphite">Expected ↓ · predicted →</th>
              {cols.map((c) => <th key={c} scope="col" className="smallcaps max-w-[84px] p-2 align-bottom text-graphite">{label(c)}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r}>
                <th scope="row" className="smallcaps p-2 text-left text-graphite">{label(r)}</th>
                {cols.map((c) => {
                  const n = confusion[r][c] ?? 0;
                  const a = n / max;
                  return (
                    <td key={c} className="mono h-12 w-16 border border-paper text-center" style={{ background: `rgb(var(--ink) / ${0.05 + a * 0.85})`, color: a > 0.45 ? "rgb(var(--paper-raised))" : "rgb(var(--ink))", outline: r === c ? "1.5px solid rgb(var(--accent))" : undefined, outlineOffset: -2 }}>
                      {n}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
