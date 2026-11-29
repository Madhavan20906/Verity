"use client";
import { useReduced } from "@/lib/useReduced";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ClaimUnderline } from "@/components/marks/ClaimUnderline";
import { VerdictMark } from "@/components/marks/Marks";
import { StampRetracted } from "@/components/marks/StampRetracted";
import { useClaimGeometry } from "@/components/manuscript/useGeometry";
import { pigment, VERDICTS, type Verdict } from "@/lib/verdicts";

// An illustrative specimen built from the report's own components. Names and papers are fictitious.
const CLAIMS: { id: string; text: string; verdict: Verdict; at: number; before: string }[] = [
  { id: "s1", before: "In one district trial, ", text: "peer tutoring raised exam scores by a third (Okafor & Lind, 2019)", verdict: "SUPPORTED", at: 1 },
  { id: "s2", before: ". Talking work through seems to matter too: ", text: "pupils who explained answers aloud kept more of the material six weeks later (Brandt, 2021)", verdict: "UNSUPPORTED", at: 2 },
  { id: "s3", before: ". ", text: "The same effect appears in adult learners (Hale et al., 2016)", verdict: "RETRACTED", at: 3 },
];
const FINAL = 5;
const STEP_MS = [700, 900, 900, 900, 900, 5200];

export function Specimen() {
  const reduce = useReduced();
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const slip = useRef<HTMLDivElement>(null);
  const geo = useClaimGeometry(box, "specimen");
  const [slipAt, setSlipAt] = useState<{ x: number; y: number } | null>(null);

  const shown = reduce ? FINAL : step;

  useEffect(() => {
    if (reduce || paused) return;
    const t = setTimeout(() => setStep((s) => (s >= FINAL ? 0 : s + 1)), STEP_MS[step] ?? 900);
    return () => clearTimeout(t);
  }, [step, paused, reduce]);

  useLayoutEffect(() => {
    if (!box.current || !slip.current) return;
    const b = box.current.getBoundingClientRect();
    const s = slip.current.getBoundingClientRect();
    setSlipAt({ x: s.left - b.left + 18, y: s.top - b.top });
  }, [geo]);

  const s2 = geo.rects.get("s2");
  const end = s2?.[s2.length - 1];

  return (
    <figure className="relative">
      <div ref={box} className="sheet relative overflow-hidden px-5 pb-6 pt-5 sm:pl-14 sm:pr-7">
        <div className="mb-4 flex items-baseline justify-between border-b border-rule pb-2">
          <span className="smallcaps text-graphite">Specimen</span>
          <span className="mono text-xs text-graphite">3 citations · {shown >= 4 ? "checked" : "checking…"}</span>
        </div>

        {/* Scan line passes once per loop */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-full motion-reduce:hidden"
          style={{ transform: `translateY(${shown === 0 ? 8 : shown >= 4 ? 100 : 15 + shown * 18}%)`, transition: `transform ${shown === 0 ? 0 : 900}ms cubic-bezier(0.2,0.8,0.2,1)`, opacity: shown >= 4 ? 0 : 1 }}
          aria-hidden="true"
        >
          <div className="h-5 -translate-y-full" style={{ background: "linear-gradient(to bottom, transparent, rgb(var(--accent) / 0.08))" }} />
          <div className="-mt-5 h-px bg-accent" />
        </div>

        <p className="relative font-serif text-[15.5px] leading-[1.75] text-ink sm:text-[16.5px]">
          {CLAIMS.map((c) => (
            <span key={c.id}>
              {c.before}<span data-claim={c.id}>{c.text}</span>
            </span>
          ))}
          , though teachers say it takes time to set up.
        </p>

        {/* Marks in the margin */}
        <div className="absolute inset-y-0 left-0 hidden w-12 sm:block" aria-hidden="true">
          {CLAIMS.map((c) => {
            const r = geo.rects.get(c.id)?.[0];
            if (!r) return null;
            const done = shown >= c.at;
            return (
              <span key={`${c.id}-${done}`} className="absolute left-4" style={{ top: r.y + r.h / 2 - 10 }}>
                <VerdictMark verdict={done ? c.verdict : null} size={20} animate={done} />
              </span>
            );
          })}
        </div>

        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          {CLAIMS.map((c) => {
            const rects = geo.rects.get(c.id);
            if (!rects) return null;
            const done = shown >= c.at;
            return (
              <ClaimUnderline key={`${c.id}-${done}`} rects={rects} variant={done ? VERDICTS[c.verdict].underline : "pending"} color={pigment(c.verdict)} animate />
            );
          })}
          {shown >= 5 && end && slipAt && (
            <g stroke={pigment("UNSUPPORTED")} fill={pigment("UNSUPPORTED")}>
              <path
                d={`M${end.x + end.w + 2},${end.y + end.h - 2} C${end.x + end.w + 40},${end.y + end.h + 50} ${slipAt.x},${slipAt.y - 60} ${slipAt.x},${slipAt.y}`}
                fill="none" strokeWidth={1.25} pathLength={1} className="ink-draw-slow"
              />
              <circle cx={end.x + end.w + 2} cy={end.y + end.h - 2} r={2.2} stroke="none" />
              <circle cx={slipAt.x} cy={slipAt.y} r={2.2} stroke="none" />
            </g>
          )}
        </svg>

        {shown >= 3 && (
          <span className="pointer-events-none absolute bottom-12 left-5 hidden mix-blend-multiply sm:block" aria-hidden="true">
            <StampRetracted width={118} date="R3" animate={!reduce} />
          </span>
        )}

        <div
          ref={slip}
          className="relative ml-auto mt-7 w-full sm:max-w-[290px] rounded border border-rule bg-paper-raised px-3.5 pb-3 pt-2.5 transition-[opacity,transform] duration-300 ease-enter"
          style={{ borderTop: `2px solid ${pigment("UNSUPPORTED")}`, opacity: shown >= 4 ? 1 : 0, transform: shown >= 4 ? "none" : "translateY(8px)" }}
        >
          <p className="flex items-center gap-2">
            <VerdictMark verdict="UNSUPPORTED" size={16} />
            <span className="smallcaps" style={{ color: pigment("UNSUPPORTED") }}>Unsupported</span>
            <span className="mono ml-auto text-xs text-graphite">R2</span>
          </p>
          <div className="clipping mt-2 bg-paper-sunk px-3 pb-2.5 pt-3 font-serif text-sm italic leading-snug">
            <span className="highlight-sweep" data-sweep={shown >= 4}>“Recall was measured once, one week after the session.”</span>
          </div>
          <p className="mono mt-1.5 text-2xs text-graphite">p. 6 · ABSTRACT ONLY</p>
        </div>
      </div>
      <figcaption className="mt-3 flex items-start justify-between gap-4 text-xs text-graphite">
        <span><span className="smallcaps text-ink">Fig. 1</span> An illustrative report. The authors and papers are fictitious.</span>
        {!reduce && (
          <button type="button" onClick={() => setPaused((p) => !p)} className="btn-ghost -mt-1.5 h-7 shrink-0" aria-pressed={paused}>
            {paused ? "Play" : "Pause"}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
