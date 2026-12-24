import { MarkCaret, MarkQuery, MarkTick } from "@/components/marks/Marks";
import { StampRetracted } from "@/components/marks/StampRetracted";
import { pigment } from "@/lib/verdicts";

function ThreadGlyph() {
  return (
    <svg width="64" height="28" viewBox="0 0 64 28" fill="none" aria-hidden="true">
      <path d="M2 22 C 22 22, 36 4, 58 5" stroke={pigment("SUPPORTED")} strokeWidth="1.3" />
      <circle cx="2" cy="22" r="2.2" fill={pigment("SUPPORTED")} />
      <rect x="56" y="2" width="7" height="9" rx="1" stroke={pigment("SUPPORTED")} strokeWidth="1.2" />
    </svg>
  );
}

const STEPS = [
  {
    title: "Does it exist?",
    body: "Each reference is looked up by DOI, title and authors in Crossref, OpenAlex and Semantic Scholar. No match in any of them is reported as not found.",
    glyph: <span className="flex gap-1"><MarkTick size={26} color={pigment("VERIFIED")} /><MarkQuery size={26} color={pigment("NOT_FOUND")} /></span>,
  },
  {
    title: "Are the details right?",
    body: "Title, authors, year and venue are compared field by field with the published record, and each difference is shown as a correction.",
    glyph: <MarkCaret size={28} color={pigment("METADATA_MISMATCH")} />,
  },
  {
    title: "Has it been retracted?",
    body: "Crossref’s retraction notices are checked for every matched paper. A retracted source is stamped, even if every detail matches.",
    glyph: <StampRetracted width={88} />,
  },
  {
    title: "Does it support the claim?",
    body: "The sentence that cites the source is tested against the source’s text by a language model (plus an entailment model when run locally; the free hosted demo uses the language model alone). The verdict shows the quote it rests on.",
    glyph: <ThreadGlyph />,
  },
];

/** Four numbered steps joined by a hairline, drawn in the same marks the report uses. */
export function HowItWorksFigure() {
  return (
    <figure>
      <ol className="grid gap-10 md:grid-cols-2 xl:grid-cols-4 xl:gap-8">
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative">
            <div className="flex items-end justify-between gap-4 border-b border-ink pb-3">
              <span className="oldstyle font-display text-[3.5rem] font-light leading-[0.8] text-ink" aria-hidden="true">{i + 1}</span>
              <span className="mb-1 flex h-9 items-end">{s.glyph}</span>
            </div>
            <h3 className="mt-4 font-display text-lg">
              <span className="sr-only">Step {i + 1}: </span>{s.title}
            </h3>
            <p className="mt-2 font-serif text-base leading-relaxed text-graphite">{s.body}</p>
          </li>
        ))}
      </ol>
      <figcaption className="mt-8 text-xs text-graphite"><span className="smallcaps text-ink">Fig. 2</span> How each citation is checked. Steps 1–3 run for every reference; step 4 runs for each sentence that cites a source Verity can read.</figcaption>
    </figure>
  );
}
