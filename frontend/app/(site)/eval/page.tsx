"use client";
import { useEffect, useState } from "react";
import { BooktabsTable, ConfusionGrid } from "@/components/figures/Figures";
import { VerdictMark } from "@/components/marks/Marks";
import { getEval } from "@/lib/api";
import type { EvalResults } from "@/lib/types";

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

const DATASET = [
  ["Real (28)", "Real OpenAlex papers across 8 fields, cited with their true details; expected verified"],
  ["Details corrupted (10)", "Real references with a perturbed year, first author or venue; expected a details mismatch"],
  ["Fabricated (5)", "Invented references with fake DOIs; expected not found"],
  ["Grey literature (10)", "Real books and reports, expected to be marked as not indexed"],
];

export default function EvalPage() {
  const [data, setData] = useState<EvalResults | null | undefined>(undefined);
  useEffect(() => { void getEval().then(setData); }, []);

  return (
    <article className="wrap py-16">
      <header className="max-w-3xl">
        <p className="section-label">Evaluation</p>
        <h1 className="mt-5 text-3xl md:text-4xl">Methods &amp; results</h1>
        <p className="mt-5 font-serif text-lg leading-snug text-graphite">
          How Verity was tested, on what, and how it did. The numbers below are read from the latest benchmark run and reported as they came out.
        </p>
      </header>

      <section aria-labelledby="methods" className="mt-16 grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 id="methods" className="section-label">1 · Methods</h2>
          <div className="mt-5 space-y-4 font-serif text-md leading-relaxed">
            <p>
              The benchmark mixes real, fabricated and detail-corrupted references with books and reports: 53 unique references (the file
              has 65 rows, and repeated rows are counted once). Items were split into dev and test sets, but matcher bugs were then fixed after
              looking at errors on both, so the figures below are a development-set result, not a held-out score. Before those fixes, the
              untouched dev split scored 76.9%. Retracted papers and claim support are not yet in the benchmark; the chatbot sample on the
              front page shows both working on real papers.
            </p>
            <p>
              Source verdicts are scored against the expected label for each reference. Support verdicts are scored per claim, and need a
              language-model key to run; when a run is source-only, the support figure is omitted rather than shown as zero.
            </p>
            <p className="text-graphite">The set is small and built automatically: the fabricated references carry fake DOIs and were not hand-checked against every index, so treat these numbers as a smoke test, not a published result.</p>
          </div>
        </div>
        <div className="lg:col-span-7">
          <BooktabsTable
            caption={<><span className="smallcaps text-ink">Table 1</span> Benchmark composition by class.</>}
            head={["Class", "Construction"]}
            rows={DATASET}
          />
        </div>
      </section>

      <section aria-labelledby="results" className="mt-20">
        <h2 id="results" className="section-label">2 · Results</h2>

        {data === undefined && <div className="skeleton-lines mt-6 h-48 max-w-3xl" aria-hidden="true" />}

        {data === null && (
          <div className="mt-6 flex max-w-2xl gap-4">
            <VerdictMark verdict="NEEDS_REVIEW" size={28} />
            <div className="font-serif text-md">
              <p className="text-ink">No benchmark results are on file yet.</p>
              <p className="mt-2 text-graphite">
                Results appear here after a run of <code className="mono rounded bg-paper-sunk px-1.5 py-0.5 text-sm">python scripts/run_benchmark.py</code> in the backend. Verity doesn’t show numbers it hasn’t measured.
              </p>
            </div>
          </div>
        )}

        {data && (
          <div className="mt-6 space-y-16">
            <figure className="max-w-3xl border-y-2 border-ink py-6">
              <p className="smallcaps text-ink">Key result</p>
              <dl className="mt-4 grid gap-8 sm:grid-cols-3">
                <div className="flex flex-col-reverse"><dt className="mt-1 font-serif text-base text-graphite">source-verdict accuracy</dt><dd className="mono text-3xl font-medium">{pct(data.source_accuracy)}</dd></div>
                {data.support_accuracy > 0 && <div className="flex flex-col-reverse"><dt className="mt-1 font-serif text-base text-graphite">support-verdict accuracy</dt><dd className="mono text-3xl font-medium">{pct(data.support_accuracy)}</dd></div>}
                <div className="flex flex-col-reverse"><dt className="mt-1 font-serif text-base text-graphite">F1 (precision {data.precision.toFixed(3)}, recall {data.recall.toFixed(3)})</dt><dd className="mono text-3xl font-medium">{data.f1.toFixed(3)}</dd></div>
              </dl>
              <figcaption className="mt-4 text-xs text-graphite">Measured on {data.total} references · run {new Date(data.run_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</figcaption>
            </figure>

            {Object.keys(data.by_class).length > 0 && (
              <div className="max-w-3xl">
                <BooktabsTable
                  caption={<><span className="smallcaps text-ink">Table 2</span> Accuracy by expected class, all references.</>}
                  head={["Class", "n", "Correct", "Accuracy"]}
                  rows={Object.entries(data.by_class).map(([k, v]) => [k.replace(/_/g, " ").toLowerCase(), v.n, v.correct, pct(v.accuracy)])}
                />
              </div>
            )}

            {Object.keys(data.confusion).length > 0 && (
              <ConfusionGrid
                confusion={data.confusion}
                caption={<><span className="smallcaps text-ink">Fig. 1</span> Source-verdict confusion matrix, n = {data.total}. The diagonal (outlined) is correct.</>}
              />
            )}

            {data.notes && <p className="max-w-3xl border-l-2 border-rule-strong pl-4 font-serif text-md text-graphite">{data.notes}</p>}
          </div>
        )}
      </section>

      <section aria-labelledby="limits" className="mt-20 max-w-3xl">
        <h2 id="limits" className="section-label">3 · Limitations</h2>
        <ul className="mt-5 space-y-3 font-serif text-md">
          <li className="border-b border-rule pb-3">The benchmark is small, so per-class accuracies have wide uncertainty; treat differences of a few points as noise.</li>
          <li className="border-b border-rule pb-3">Index coverage drives the “not found” class: a real paper missing from all three indexes is scored as an error.</li>
          <li className="border-b border-rule pb-3">Support verdicts depend on what text is openly available; many are judged from abstracts alone.</li>
        </ul>
      </section>
    </article>
  );
}
