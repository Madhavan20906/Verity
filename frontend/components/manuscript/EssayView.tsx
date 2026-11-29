"use client";
import type { RefObject } from "react";
import { ClaimUnderline } from "@/components/marks/ClaimUnderline";
import { VerdictMark } from "@/components/marks/Marks";
import type { ClaimView, Manuscript } from "@/lib/report";
import { VERDICTS, pigment, type Verdict } from "@/lib/verdicts";
import type { Geometry } from "./useGeometry";
import { MarginRail } from "./MarginRail";
import { ScanLine } from "./ScanLine";

export type ClaimEvent = "hover" | "leave" | "select";

export interface EssayViewProps {
  sheetRef: RefObject<HTMLDivElement | null>;
  geometry: Geometry;
  manuscript: Manuscript | null;
  claims: Map<string, ClaimView>;
  header: React.ReactNode;
  footer: React.ReactNode;
  /** Claims that are lit by the current hover or selection; null when nothing is focused. */
  lit: Set<string> | null;
  filter: Verdict | null;
  progress: number | null;
  onClaim: (id: string, e: ClaimEvent) => void;
}

export function matchesFilter(c: ClaimView, filter: Verdict | null) {
  return !filter || c.verdicts.includes(filter);
}

export function EssayView({ sheetRef, geometry, manuscript, claims, header, footer, lit, filter, progress, onClaim }: EssayViewProps) {
  const seen = new Set<string>();

  return (
    <div ref={sheetRef} className="sheet relative isolate" data-focus={lit ? "true" : undefined}>
      {header}
      <div className="relative px-5 pb-10 pt-8 md:pl-[76px] md:pr-12 xl:pr-14">
        {progress !== null && <ScanLine progress={progress} />}
        {manuscript ? (
          <div className="prose-ms max-w-measure">
            {manuscript.paragraphs.map((p) => (
              <p key={p.start}>
                {p.segments.map((s) => {
                  if (!s.claimId) return <span key={s.start}>{s.text}</span>;
                  const c = claims.get(s.claimId);
                  if (!c) return <span key={s.start}>{s.text}</span>;
                  const first = !seen.has(c.id);
                  seen.add(c.id);
                  const off = !matchesFilter(c, filter);
                  const dim = (lit && !lit.has(c.id)) || off;
                  const on = lit?.has(c.id);
                  return (
                    <span
                      key={s.start}
                      id={first ? `claim-${c.id}` : undefined}
                      data-claim={c.id}
                      data-underline={c.verdict ? VERDICTS[c.verdict].underline : "pending"}
                      role="button"
                      tabIndex={first ? 0 : -1}
                      aria-controls={c.links.map((l) => `slip-${l.refId}`).join(" ")}
                      aria-pressed={on ? true : undefined}
                      className="cursor-pointer rounded-[2px] transition-[opacity,background-color,color] duration-200 ease-enter"
                      style={{
                        opacity: dim ? (off ? 0.5 : 0.55) : 1,
                        color: off ? "rgb(var(--graphite))" : undefined,
                        backgroundColor: on && c.verdict ? pigment(c.verdict, 0.09) : undefined,
                        boxShadow: on && c.verdict ? `0 0 0 2px ${pigment(c.verdict, 0.09)}` : undefined,
                      }}
                      onMouseEnter={() => onClaim(c.id, "hover")}
                      onMouseLeave={() => onClaim(c.id, "leave")}
                      onFocus={() => onClaim(c.id, "hover")}
                      onBlur={() => onClaim(c.id, "leave")}
                      onClick={() => onClaim(c.id, "select")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClaim(c.id, "select"); }
                      }}
                    >
                      {s.text}
                      {first && (
                        <>
                          <span className="sr-only"> (cited claim: {c.verdict ? VERDICTS[c.verdict].label : "still being checked"})</span>
                          <span className="ml-0.5 inline-block align-[-2px] md:hidden" aria-hidden="true">
                            <VerdictMark verdict={c.verdict} size={14} />
                          </span>
                        </>
                      )}
                    </span>
                  );
                })}
              </p>
            ))}
          </div>
        ) : (
          <div className="skeleton-lines h-64 max-w-measure" aria-hidden="true" />
        )}
        {footer}
      </div>

      {/* Underlines and rail marks are measured overlays; the claim text carries the accessible meaning. */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible print:hidden" aria-hidden="true">
        {[...geometry.rects].map(([id, rects]) => {
          const c = claims.get(id);
          if (!c) return null;
          const variant = c.verdict ? VERDICTS[c.verdict].underline : "pending";
          return (
            <ClaimUnderline
              key={`${id}-${c.verdict ?? "pending"}`}
              rects={rects}
              variant={variant}
              color={c.verdict ? pigment(c.verdict) : "rgb(var(--pencil))"}
              animate
              muted={!matchesFilter(c, filter) || (!!lit && !lit.has(id))}
            />
          );
        })}
      </svg>
      <MarginRail geometry={geometry} claims={claims} lit={lit} filter={filter} onClaim={onClaim} />
    </div>
  );
}
