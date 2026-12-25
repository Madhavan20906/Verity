import type { Metadata } from "next";

export const metadata: Metadata = { title: "Principles and limits — Verity" };

const ARTICLES = [
  { title: "Verification, not accusation", body: "Verity checks sources. It never judges authorship or intent, and it says nothing about who wrote an essay or how. A flagged citation is often an honest mistake: a wrong year, a garbled title, a paper half-remembered from a lecture." },
  { title: "Evidence or abstain", body: "No verified quote, no Supported, Partly supported or Contradicted verdict: each rests on a quote that Verity has matched against the source text. When it can’t read the source it says so, and the verdict is “no access”, never a guess." },
  { title: "People decide", body: "Findings are for review. A teacher can agree with or override each one and add a note. Nothing is graded, reported or shared automatically." },
  { title: "Fair by design", body: "There is no AI-text detection; those tools misfire on non-native writers. Every essay gets the same checks, and the report shows its working so anyone can follow the reasoning." },
  { title: "Honest about limits", body: "The indexes Verity relies on are uneven, and the models that judge support make mistakes. The limits are listed below, and the evaluation reports the numbers as they came out." },
];

const PIPELINE = [
  ["Ingest", "PDF · DOCX · text"],
  ["Sections", "find the reference list"],
  ["Parse", "split and read each entry"],
  ["Link", "numeric and author–year citations"],
  ["Resolve", "Crossref · OpenAlex · Semantic Scholar"],
  ["Retraction", "Crossref notices"],
  ["Evidence", "open-access text, else the abstract"],
  ["Support", "DeBERTa-v3 entailment + Gemini"],
  ["Report", "verdicts, quotes, summary"],
];

const LIMITS = [
  "Index coverage is weaker for non-English, older, humanities and regional journals, and for books.",
  "Paywalled papers are checked against abstracts only; confidence is capped at medium and labelled as such.",
  "The entailment model and the language model can misjudge nuanced or highly technical claims.",
  "Numeric and author–year styles are better supported than unusual citation styles.",
  "Superscript citations in PDFs may be missed, and scanned PDFs without selectable text can’t be read.",
  "When an external index is down, coverage drops; the report says which source was unavailable.",
];

const THIRD_PARTY = [
  ["Crossref REST API", "metadata, retraction notices", "Crossref terms"],
  ["OpenAlex", "metadata, abstracts, open-access links", "CC0 data"],
  ["Semantic Scholar API", "metadata fallback", "S2 API terms"],
  ["Unpaywall", "open-access PDF links", "Unpaywall terms"],
  ["Google Gemini", "reference parsing, support judgement", "Google AI terms"],
  ["cross-encoder/nli-deberta-v3-base", "entailment scoring", "MIT"],
  ["BAAI/bge-small-en-v1.5", "passage retrieval", "MIT"],
  ["Fraunces, Source Serif 4, Instrument Sans, IBM Plex Mono", "type", "SIL OFL 1.1"],
];

const ROMAN = ["I", "II", "III", "IV", "V"];

export default function AboutPage() {
  return (
    <article className="wrap py-16">
      <header className="max-w-3xl">
        <p className="section-label">Colophon &amp; principles</p>
        <h1 className="mt-5 text-3xl md:text-4xl">How Verity decides, and where it stops</h1>
        <p className="mt-5 font-serif text-lg leading-snug text-graphite">Five principles that shape every verdict, the machinery behind them, and the limits a reader should keep in mind.</p>
      </header>

      <section aria-labelledby="principles" className="mt-16 max-w-3xl">
        <h2 id="principles" className="sr-only">Principles</h2>
        <ol className="space-y-12">
          {ARTICLES.map((a, i) => (
            <li key={a.title} className="grid gap-x-8 md:grid-cols-[80px_1fr]">
              <span className="smallcaps pt-2 text-accent" aria-hidden="true">Art. {ROMAN[i]}</span>
              <div>
                <h3 className="text-xl">{a.title}</h3>
                <p className="mt-3 font-serif text-md text-ink first-letter:float-left first-letter:mr-2 first-letter:mt-1 first-letter:font-display first-letter:text-[3.4rem] first-letter:leading-[0.8] first-letter:text-accent">
                  {a.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="arch" className="mt-24">
        <p className="section-label">Architecture</p>
        <h2 id="arch" className="mt-4 text-2xl">From manuscript to report</h2>
        <figure className="mt-8">
          <ol className="flex flex-wrap items-stretch gap-y-6">
            {PIPELINE.map(([name, note], i) => (
              <li key={name} className="flex items-center">
                <div className="w-[150px] border border-ink bg-paper-raised px-3 py-2.5 sm:w-[160px]">
                  <span className="mono block text-2xs text-graphite">{String(i + 1).padStart(2, "0")}</span>
                  <span className="block font-display text-md leading-tight">{name}</span>
                  <span className="mono mt-1 block text-2xs leading-snug text-graphite">{note}</span>
                </div>
                {i < PIPELINE.length - 1 && <span className="mx-2 h-px w-5 bg-ink" aria-hidden="true" />}
              </li>
            ))}
          </ol>
          <figcaption className="mt-5 text-xs text-graphite">
            <span className="smallcaps text-ink">Fig. 1</span> The pipeline. References are resolved concurrently; the report streams in as each one finishes.
          </figcaption>
        </figure>
      </section>

      <div className="mt-24 grid gap-16 lg:grid-cols-2">
        <section aria-labelledby="limits">
          <p className="section-label">Limitations</p>
          <h2 id="limits" className="mt-4 text-2xl">What Verity can’t do well</h2>
          <ul className="mt-6 space-y-3 font-serif text-md">
            {LIMITS.map((l) => <li key={l} className="border-b border-rule pb-3">{l}</li>)}
          </ul>
        </section>
        <section aria-labelledby="privacy">
          <p className="section-label">Privacy</p>
          <h2 id="privacy" className="mt-4 text-2xl">What happens to your document</h2>
          <p className="mt-6 font-serif text-md leading-relaxed">
            Documents are processed for the check and kept for at most 24 hours. Deleting a report from its page removes it at once; cached answers from the language model, which can contain sentences from the essay, expire on their own within 24 hours. Nothing is used for training.
            Server logs hold job IDs, timings, the titles and DOIs of references being looked up, and short excerpts of failed language-model replies. The cache of scholarly lookups holds index records, not essays.
          </p>
        </section>
      </div>

      <section aria-labelledby="licenses" className="mt-24 max-w-4xl">
        <p className="section-label">Third parties</p>
        <h2 id="licenses" className="mt-4 text-2xl">Services, models and licences</h2>
        <table className="mt-6 w-full border-y-2 border-ink text-left text-sm">
          <thead>
            <tr className="border-b border-ink"><th className="py-2 pr-4 font-semibold">Component</th><th className="py-2 pr-4 font-semibold">Used for</th><th className="py-2 font-semibold">Licence</th></tr>
          </thead>
          <tbody className="font-serif text-base">
            {THIRD_PARTY.map(([c, use, lic]) => (
              <tr key={c} className="border-b border-rule last:border-0"><td className="py-2 pr-4">{c}</td><td className="py-2 pr-4 text-graphite">{use}</td><td className="mono py-2 text-xs">{lic}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-sm text-graphite">
          Full list in <a className="underline" href="https://github.com/Madhavan20906/Verity/blob/main/THIRD_PARTY.md" target="_blank" rel="noopener noreferrer">THIRD_PARTY.md<span className="sr-only"> (opens in a new tab)</span></a>. Built by Madhavan P, third-year CSE, Chennai Institute of Technology, for SLAY HACKS 2026.
        </p>
      </section>
    </article>
  );
}
