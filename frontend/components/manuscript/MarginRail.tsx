"use client";
import { VerdictMark } from "@/components/marks/Marks";
import type { ClaimView } from "@/lib/report";
import type { Verdict } from "@/lib/verdicts";
import type { ClaimEvent } from "./EssayView";
import type { Geometry } from "./useGeometry";

/** Marks in the left margin, level with the first line of each claim. Duplicates the in-text controls for pointer users. */
export function MarginRail({ geometry, claims, lit, filter, onClaim }: {
  geometry: Geometry;
  claims: Map<string, ClaimView>;
  lit: Set<string> | null;
  filter: Verdict | null;
  onClaim: (id: string, e: ClaimEvent) => void;
}) {
  const placed: { id: string; top: number; left: number; c: ClaimView }[] = [];
  for (const [id, rects] of geometry.rects) {
    const c = claims.get(id);
    if (!c || !rects[0]) continue;
    const top = rects[0].y + rects[0].h / 2 - 10;
    const prev = placed[placed.length - 1];
    const crowd = prev && Math.abs(prev.top - top) < 16;
    placed.push({ id, top: crowd ? prev.top : top, left: crowd ? Math.min(prev.left + 18, 42) : 24, c });
  }

  return (
    <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-[68px] md:block" aria-hidden="true">
      {placed.map(({ id, top, left, c }) => {
        const off = filter && !c.verdicts.includes(filter);
        const dim = off || (lit && !lit.has(id));
        return (
          <button
            key={id}
            type="button"
            tabIndex={-1}
            className="pointer-events-auto absolute grid h-6 w-6 place-items-center rounded-full transition-[opacity,transform] duration-200 ease-enter hover:scale-110"
            style={{ top, left: left - 2, opacity: dim ? 0.45 : 1, transform: off ? "scale(0.45)" : undefined }}
            onMouseEnter={() => onClaim(id, "hover")}
            onMouseLeave={() => onClaim(id, "leave")}
            onClick={() => onClaim(id, "select")}
          >
            <VerdictMark key={c.verdict ?? "pending"} verdict={off ? null : c.verdict} size={20} animate />
          </button>
        );
      })}
    </div>
  );
}
