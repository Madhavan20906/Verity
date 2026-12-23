import { ClaimUnderline } from "@/components/marks/ClaimUnderline";
import { VerdictMark } from "@/components/marks/Marks";
import { VERDICTS, pigment, type Verdict } from "@/lib/verdicts";

const ROWS: { group: string; verdicts: Verdict[] }[] = [
  { group: "The source", verdicts: ["VERIFIED", "METADATA_MISMATCH", "NOT_FOUND", "RETRACTED", "UNVERIFIABLE_TYPE", "COULD_NOT_CHECK"] },
  { group: "The claim", verdicts: ["SUPPORTED", "PARTIAL", "UNSUPPORTED", "CONTRADICTED", "NEEDS_REVIEW", "NO_ACCESS"] },
];

/** A proofreader’s key: each mark and underline, and what it means. */
export function MarksKey() {
  return (
    <div className="grid gap-12 lg:grid-cols-2">
      {ROWS.map((row) => (
        <div key={row.group}>
          <h3 className="section-label mb-2">{row.group}</h3>
          <dl>
            {row.verdicts.map((v) => (
              <div key={v} className="grid grid-cols-[28px_120px_1fr] items-start gap-x-3 border-b border-rule py-3 sm:grid-cols-[28px_150px_1fr]">
                <dt className="contents">
                  <VerdictMark verdict={v} size={22} />
                  <span>
                    <span className="smallcaps block" style={{ color: pigment(v) }}>{VERDICTS[v].label}</span>
                    <svg width="96" height="10" className="mt-1.5 overflow-visible" aria-hidden="true">
                      <ClaimUnderline rects={[{ x: 0, y: 0, w: 92, h: 7 }]} variant={VERDICTS[v].underline} color={pigment(v)} />
                    </svg>
                  </span>
                </dt>
                <dd className="font-serif text-base leading-snug text-graphite">{VERDICTS[v].description}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}
