"use client";
import { VerdictMark } from "@/components/marks/Marks";
import { StampRetracted } from "@/components/marks/StampRetracted";
import { pigment, VERDICTS, type Verdict } from "@/lib/verdicts";

export interface BibEntry { ref_id: string; raw: string; verdict: Verdict | null }

/** The reference list, typeset with hanging indents; each entry carries its source mark. */
export function Bibliography({ entries, activeRef, filterMatch, onRef }: {
  entries: BibEntry[];
  activeRef: string | null;
  filterMatch: (refId: string) => boolean;
  onRef: (refId: string, e: "hover" | "leave" | "select") => void;
}) {
  if (!entries.length) return null;
  return (
    <section aria-labelledby="refs-head" className="mt-12 max-w-measure">
      <h2 id="refs-head" className="section-label mb-5">References</h2>
      <ol className="space-y-3 font-serif text-base leading-relaxed text-ink">
        {entries.map((e) => {
          const off = !filterMatch(e.ref_id);
          const on = activeRef === e.ref_id;
          return (
            <li key={e.ref_id} className="relative" style={{ opacity: off ? 0.45 : 1 }}>
              <span className="absolute -left-[54px] top-0.5 hidden md:block" aria-hidden="true">
                <VerdictMark verdict={e.verdict} size={18} />
              </span>
              <button
                type="button"
                aria-controls={`slip-${e.ref_id}`}
                aria-pressed={on || undefined}
                className="block w-full rounded-[2px] pl-7 -indent-7 text-left transition-colors duration-200 [overflow-wrap:anywhere]"
                style={{ backgroundColor: on && e.verdict ? pigment(e.verdict, 0.08) : undefined }}
                onMouseEnter={() => onRef(e.ref_id, "hover")}
                onMouseLeave={() => onRef(e.ref_id, "leave")}
                onClick={() => onRef(e.ref_id, "select")}
              >
                <span className="mono mr-2 text-xs text-graphite">{e.ref_id}</span>
                <span
                  style={
                    e.verdict === "NOT_FOUND"
                      ? { textDecoration: "line-through", textDecorationColor: pigment("NOT_FOUND"), textDecorationThickness: "1px" }
                      : undefined
                  }
                >
                  {e.raw}
                </span>
                <span className="sr-only"> — {e.verdict ? VERDICTS[e.verdict].label : "still being checked"}</span>
                {e.verdict === "RETRACTED" && (
                  <span className="ml-2 inline-block indent-0"><StampRetracted width={84} /></span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
