import { HeroActions } from "@/components/landing/HeroActions";
import { HowItWorksFigure } from "@/components/landing/HowItWorksFigure";
import { KeyFindings } from "@/components/landing/KeyFindings";
import { ManuscriptSheets } from "@/components/landing/ManuscriptSheets";
import { MarksKey } from "@/components/landing/MarksKey";
import { Specimen } from "@/components/landing/Specimen";
import { UploadSheet } from "@/components/landing/UploadSheet";

function SectionHead({ id, label, title, deck }: { id: string; label: string; title: string; deck?: string }) {
  return (
    <header className="mb-10 max-w-3xl">
      <p className="section-label">{label}</p>
      <h2 id={id} className="mt-4 text-2xl md:text-3xl">{title}</h2>
      {deck && <p className="mt-3 max-w-2xl font-serif text-md text-graphite">{deck}</p>}
    </header>
  );
}

export default function HomePage() {
  return (
    <>
      {/* Front page: headline left, the live specimen right */}
      <section className="wrap grid gap-14 pb-20 pt-12 md:pt-16 lg:grid-cols-12 lg:gap-12 lg:pb-28" aria-labelledby="hero-title">
        <div className="lg:col-span-7 lg:pt-6">
          <p className="section-label max-w-md">Citation verification</p>
          <h1 id="hero-title" className="mt-6 max-w-[14ch] text-balance text-[2.6rem] leading-[1.02] sm:text-4xl xl:text-5xl" style={{ fontVariationSettings: '"SOFT" 50, "WONK" 0' }}>
            Every citation, checked against the source.
          </h1>
          <p className="mt-6 max-w-[54ch] font-serif text-md text-graphite md:text-lg md:leading-[1.5]">
            Verity finds each source, checks its details and whether it has been retracted, then reads it to see if it supports the sentence that cites it. Every Supported, Partly supported or Contradicted verdict comes with the quote behind it.
          </p>
          <div className="mt-9"><HeroActions /></div>
          <p className="mono mt-10 text-xs text-graphite">Crossref · OpenAlex · Semantic Scholar · Unpaywall</p>
        </div>
        <div className="lg:col-span-5"><Specimen /></div>
      </section>

      <section className="border-y border-rule bg-paper-sunk/50 py-20" aria-labelledby="desk-title">
        <div className="wrap">
          <SectionHead id="desk-title" label="Manuscripts on the desk" title="Open a sample report" deck="From a chatbot answer that cites a retracted study to a clean literature review. Each opens a saved check, replayed in a few seconds, and any report can be re-run live." />
          <ManuscriptSheets />
        </div>
      </section>

      <section id="how" className="wrap scroll-mt-8 py-24" aria-labelledby="how-title">
        <SectionHead id="how-title" label="Method" title="Four questions for every reference" />
        <HowItWorksFigure />
      </section>

      <section className="wrap pb-24" aria-labelledby="key-title">
        <SectionHead id="key-title" label="Key to the marks" title="Read a report like a marked-up proof" deck="Each verdict has its own mark and underline, so the shape carries the meaning, in colour, in grayscale and in print." />
        <MarksKey />
      </section>

      <section className="wrap" aria-label="Evaluation">
        <KeyFindings />
      </section>

      <section id="submit" className="scroll-mt-8 border-t border-rule py-24" aria-labelledby="submit-title">
        <div className="wrap">
          <SectionHead id="submit-title" label="Submit a manuscript" title="Check your own essay or paper" deck="Verity needs the reference list. Put it at the end under a heading such as References or Works Cited." />
          <UploadSheet />
        </div>
      </section>
    </>
  );
}
