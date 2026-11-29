"use client";
import { useId } from "react";
import { pigment } from "@/lib/verdicts";

/** Rubber stamp, rotated −6°, with worn ink from a noise mask. Presses down when `animate` is set. */
export function StampRetracted({ date, animate = false, width = 150 }: { date?: string | null; animate?: boolean; width?: number }) {
  const id = useId().replace(/:/g, "");
  const h = date ? 58 : 46;
  return (
    <span
      className={`inline-block align-middle ${animate ? "stamp-press" : ""}`}
      style={{ transform: "rotate(-6deg)", color: pigment("RETRACTED") }}
      role="img"
      aria-label={date ? `Retracted ${date}` : "Retracted"}
    >
      <svg width={width} height={(width / 160) * h} viewBox={`0 0 160 ${h}`} aria-hidden="true" focusable="false">
        <defs>
          <filter id={`n${id}`} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="7" />
            <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -4.2 1.75" />
          </filter>
          <mask id={`m${id}`}>
            <rect width="160" height={h} fill="#fff" />
            <rect width="160" height={h} filter={`url(#n${id})`} />
          </mask>
        </defs>
        <g mask={`url(#m${id})`} fill="none" stroke="currentColor">
          <rect x="2" y="2" width="156" height={h - 4} rx="3" strokeWidth="2.4" />
          <rect x="6.5" y="6.5" width="147" height={h - 13} rx="1.5" strokeWidth="1" />
          <text
            x="80"
            y={date ? 31 : 30}
            textAnchor="middle"
            fill="currentColor"
            stroke="none"
            style={{ fontFamily: "var(--font-ui)", fontStretch: "75%", fontWeight: 700, fontSize: 21, letterSpacing: "0.16em" }}
          >
            RETRACTED
          </text>
          {date && (
            <text x="80" y="47" textAnchor="middle" fill="currentColor" stroke="none" style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, letterSpacing: "0.08em" }}>
              {date}
            </text>
          )}
        </g>
      </svg>
    </span>
  );
}
