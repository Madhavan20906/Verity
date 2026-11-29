"use client";
import type { ClaimView } from "@/lib/report";
import { isIssue, pigment, VERDICTS, type Verdict } from "@/lib/verdicts";
import type { Geometry } from "./useGeometry";

/** The whole essay as a thin bar; a tick for each cited claim, longer for issues. */
export function Minimap({ geometry, claims, filter, onJump }: {
  geometry: Geometry;
  claims: Map<string, ClaimView>;
  filter: Verdict | null;
  onJump: (id: string) => void;
}) {
  const H = 240;
  if (!geometry.height) return null;
  return (
    <nav aria-label="Claims in this essay" className="sticky top-[136px] hidden xl:block">
      <p className="smallcaps mb-2 text-pencil" aria-hidden="true">Map</p>
      <div className="relative w-3" style={{ height: H }}>
        <div className="absolute inset-y-0 left-1/2 w-px bg-rule-strong" />
        {[...geometry.rects].map(([id, rects]) => {
          const c = claims.get(id);
          if (!c || !rects[0]) return null;
          const top = (rects[0].y / geometry.height) * H;
          const issue = isIssue(c.verdict);
          const off = filter && !c.verdicts.includes(filter);
          return (
            <button
              key={id}
              type="button"
              onClick={() => onJump(id)}
              className="absolute left-1/2 -translate-x-1/2 py-1"
              style={{ top: top - 4, opacity: off ? 0.3 : 1 }}
              aria-label={`Go to claim: ${c.verdict ? VERDICTS[c.verdict].label : "pending"} — ${c.text.slice(0, 60)}`}
            >
              <span className="block h-[2px] rounded-full" style={{ width: issue ? 14 : 8, background: c.verdict ? pigment(c.verdict) : "rgb(var(--pencil))" }} />
            </button>
          );
        })}
      </div>
    </nav>
  );
}
