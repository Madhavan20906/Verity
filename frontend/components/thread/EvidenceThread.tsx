"use client";
import { useLayoutEffect, useState } from "react";

export interface ThreadPair { claimId: string; refId: string; color: string }
interface Drawn { key: string; d: string; color: string; a: [number, number]; b: [number, number] }

/** Decorative Bézier thread from a claim’s last line to its source slip. The relation itself is exposed via aria-controls. */
export function EvidenceThread({ pairs }: { pairs: ThreadPair[] }) {
  const [drawn, setDrawn] = useState<Drawn[]>([]);
  const [clip, setClip] = useState<[number, number]>([0, 0]);
  const key = pairs.map((p) => `${p.claimId}>${p.refId}`).join("|");

  useLayoutEffect(() => {
    if (!pairs.length) { setDrawn([]); return; }
    let frame = 0;
    const compute = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Draw only between the sticky report header and the bottom of the dossier's visible area.
        const top = document.querySelector("[data-report-head]")?.getBoundingClientRect().bottom ?? 0;
        const panel = document.querySelector("[data-dossier]")?.getBoundingClientRect();
        const floor = panel ? Math.min(panel.bottom, window.innerHeight) : window.innerHeight;
        const ceil = Math.max(top, panel?.top ?? 0);
        setClip([top, floor]);
        const out: Drawn[] = [];
        pairs.forEach((p, i) => {
          const spans = document.querySelectorAll<HTMLElement>(`[data-claim="${CSS.escape(p.claimId)}"]`);
          const slip = document.querySelector<HTMLElement>(`[data-slip="${CSS.escape(p.refId)}"]`);
          const last = spans[spans.length - 1];
          if (!last || !slip) return;
          const lines = last.getClientRects();
          const r = lines[lines.length - 1];
          const s = slip.getBoundingClientRect();
          if (!r || s.bottom < ceil + 16 || s.top > floor - 8 || r.bottom < top + 4 || r.top > window.innerHeight) return;
          const a: [number, number] = [r.right + 3, r.bottom - 2];
          const b: [number, number] = [s.left - 2, Math.min(Math.max(s.top + 16 + i * 6, ceil + 8), floor - 8)];
          const dx = Math.max(40, (b[0] - a[0]) * 0.55);
          out.push({ key: `${p.claimId}>${p.refId}`, color: p.color, a, b, d: `M${a[0]},${a[1]} C${a[0] + dx},${a[1]} ${b[0] - dx},${b[1]} ${b[0]},${b[1]}` });
        });
        setDrawn(out);
      });
    };
    compute();
    window.addEventListener("scroll", compute, { capture: true, passive: true });
    window.addEventListener("resize", compute);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", compute, { capture: true });
      window.removeEventListener("resize", compute);
    };
    // pairs is derived from key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <svg className="no-print pointer-events-none fixed inset-0 z-30 h-full w-full" aria-hidden="true" style={{ clipPath: `inset(${clip[0]}px 0 calc(100% - ${clip[1]}px) 0)` }}>
      {drawn.map((t) => (
        <g key={t.key} stroke={t.color} fill={t.color}>
          <path d={t.d} fill="none" strokeWidth={1.25} pathLength={1} className="ink-draw" />
          <circle cx={t.a[0]} cy={t.a[1]} r={2.25} stroke="none" />
          <circle cx={t.b[0]} cy={t.b[1]} r={2.25} stroke="none" />
        </g>
      ))}
    </svg>
  );
}
