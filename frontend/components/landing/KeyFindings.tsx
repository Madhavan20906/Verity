"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getEval } from "@/lib/api";
import type { EvalResults } from "@/lib/types";

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/** Headline numbers from the latest benchmark run, read live. Renders nothing when there is no run. */
export function KeyFindings() {
  const [data, setData] = useState<EvalResults | null | undefined>(undefined);
  useEffect(() => { void getEval().then(setData); }, []);

  if (data === undefined) return <div className="skeleton-lines mb-24 h-36 max-w-3xl" aria-hidden="true" />;
  if (data === null) return null;

  const figures = [
    { value: pct(data.source_accuracy), label: "of references given the right source verdict" },
    ...(data.support_accuracy > 0 ? [{ value: pct(data.support_accuracy), label: "of claims given the right support verdict" }] : []),
    ...(data.by_class.VERIFIED ? [{ value: `${data.by_class.VERIFIED.correct}/${data.by_class.VERIFIED.n}`, label: "real papers passed with no false flag" }] : []),
    { value: data.total.toLocaleString(), label: "unique references in the benchmark" },
  ].slice(0, 3);

  return (
    <figure className="mb-24 max-w-4xl">
      <div className="border-y-2 border-ink py-6">
        <p className="smallcaps text-ink">Key findings</p>
        <dl className="mt-4 grid gap-8 sm:grid-cols-3">
          {figures.map((f) => (
            <div key={f.label}>
              <dt className="sr-only">{f.label}</dt>
              <dd className="mono text-3xl font-medium tracking-tight text-ink">{f.value}</dd>
              <dd className="mt-1 font-serif text-base text-graphite">{f.label}</dd>
            </div>
          ))}
        </dl>
      </div>
      <figcaption className="mt-3 text-xs text-graphite">
        <span className="smallcaps text-ink">Fig. 3</span> Measured on {data.total} references (development set, not held out; see methods), run {new Date(data.run_at).toLocaleDateString(undefined, { dateStyle: "medium" })}.{" "}
        <Link href="/eval" className="underline">Methods and full results</Link>
      </figcaption>
    </figure>
  );
}
