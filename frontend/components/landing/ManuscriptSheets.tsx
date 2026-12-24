"use client";
import { useReduced } from "@/lib/useReduced";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { getSamples, submitSample } from "@/lib/api";
import { WAKING_TEXT, useWaking } from "@/lib/useWaking";
import { EASE_ENTER } from "@/lib/motion";
import type { SampleInfo } from "@/lib/types";

const TILT = [-1.5, 0.8, -0.6];

/** Decorative “greeking”: ruled bars that read as typeset text at a glance. */
function Lines({ widths, cols = 1 }: { widths: number[]; cols?: 1 | 2 }) {
  return (
    <div className={cols === 2 ? "grid grid-cols-2 gap-x-3" : ""} aria-hidden="true">
      {widths.map((w, i) => (
        <span key={i} className="mt-[7px] block h-[3px] rounded-full bg-rule" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

const LAYOUTS: Record<number, (s: SampleInfo) => ReactNode> = {
  4: (s) => (
    <>
      <p className="smallcaps text-graphite">Pasted from a chatbot</p>
      <p className="mt-2 border-l-2 border-rule-strong pl-3 font-display text-lg leading-tight">{s.topic}</p>
      <div className="mt-4"><Lines widths={[100, 97, 100, 91, 100, 64, 0, 100, 95, 100, 100, 58]} /></div>
    </>
  ),
  1: (s) => (
    <>
      <p className="text-center font-serif text-xs italic text-graphite">Year 11 · English</p>
      <p className="mt-1 text-center font-display text-lg leading-tight">{s.topic}</p>
      <div className="mt-4"><Lines widths={[100, 96, 100, 88, 100, 72, 0, 100, 94, 100, 61]} /></div>
    </>
  ),
  2: (s) => (
    <>
      <p className="smallcaps text-graphite">Literature review</p>
      <p className="mt-1 font-display text-lg leading-tight">{s.topic}</p>
      <div className="mt-3 border-y border-rule py-2"><Lines widths={[100, 92, 97, 60]} /></div>
      <div className="mt-2"><Lines cols={2} widths={[100, 100, 94, 98, 100, 90, 70, 100, 96, 52]} /></div>
    </>
  ),
  3: (s) => (
    <>
      <p className="font-display text-lg leading-tight">{s.topic}</p>
      <div className="mt-1 h-px w-12 bg-ink" />
      <div className="mt-4"><Lines widths={[100, 100, 98, 100, 84, 0, 100, 100, 96, 100, 100, 44]} /></div>
    </>
  ),
};

/** Sample manuscripts laid on the desk, slightly askew. Opening one turns it into the report. */
export function ManuscriptSheets() {
  const router = useRouter();
  const reduce = useReduced();
  const [samples, setSamples] = useState<SampleInfo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waking, watch] = useWaking();

  const load = () => { setFailed(false); watch(getSamples()).then(setSamples).catch(() => setFailed(true)); };
  useEffect(load, [watch]); // watch is stable, so this runs once

  const open = async (n: number) => {
    setOpening(n); setError(null);
    try {
      const [jobId] = await Promise.all([watch(submitSample(n, "teacher")), new Promise((r) => setTimeout(r, reduce ? 0 : 450))]);
      router.push(`/check/${jobId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verity couldn’t open that sample.");
      setOpening(null);
    }
  };

  if (failed)
    return (
      <p className="max-w-xl border-l-2 border-rule-strong pl-4 font-serif text-md text-graphite">
        The sample desk is empty: Verity’s service isn’t answering right now.{" "}
        <button type="button" onClick={load} className="btn-text">Try again</button>
      </p>
    );

  if (!samples)
    return (
      <div>
        {waking && <p role="status" className="mb-4 font-serif text-base text-graphite">{WAKING_TEXT}</p>}
        <div className="skeleton-lines h-72 max-w-4xl" aria-hidden="true" />
      </div>
    );

  return (
    <div>
      <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3 lg:gap-0">
        {samples.slice(0, 3).map((s, i) => {
          const isOpening = opening === s.n;
          const other = opening !== null && !isOpening;
          return (
            <motion.li
              key={s.n}
              className="relative lg:-mx-2"
              initial={false}
              animate={
                reduce
                  ? { opacity: other ? 0 : 1 }
                  : isOpening
                  ? { rotate: 0, scale: 1.04, y: -14, zIndex: 10 }
                  : other
                  ? { opacity: 0, x: i === 0 ? -40 : 40, rotate: TILT[i] * 2 }
                  : { rotate: TILT[i], scale: 1, y: 0, opacity: 1, x: 0 }
              }
              whileHover={reduce || opening !== null ? undefined : { rotate: 0, y: -6, transition: { duration: 0.22, ease: EASE_ENTER } }}
              transition={{ duration: 0.45, ease: EASE_ENTER }}
              style={{ zIndex: 3 - i }}
            >
              <button
                type="button"
                onClick={() => open(s.n)}
                disabled={opening !== null}
                className="group block w-full text-left"
                aria-describedby={`sample-${s.n}-meta`}
              >
                <span className="sheet block min-h-[300px] px-6 pb-6 pt-5 transition-shadow duration-200 group-hover:shadow-[0_1px_0_rgb(var(--rule)),0_18px_36px_-16px_rgb(28_27_24/0.3)]">
                  <span className="mb-4 flex items-baseline justify-between border-b border-rule pb-2">
                    <span className="mono shrink-0 whitespace-nowrap text-xs text-graphite">Sample №&nbsp;{s.n}</span>
                    <span className="smallcaps text-graphite">{s.label}</span>
                  </span>
                  {(LAYOUTS[s.n] ?? LAYOUTS[3])(s)}
                </span>
              </button>
              <p id={`sample-${s.n}-meta`} className="mt-3 px-1 text-sm text-graphite">
                {isOpening ? "Opening the report…" : <><span className="font-semibold text-ink">Open the report</span> · a saved check, replayed</>}
              </p>
            </motion.li>
          );
        })}
      </ul>
      {waking && <p role="status" className="mt-6 font-serif text-base text-graphite">{WAKING_TEXT}</p>}
      {error && <p className="mt-6 font-serif text-md" style={{ color: "rgb(var(--v-notfound))" }} role="alert">{error}</p>}
    </div>
  );
}
