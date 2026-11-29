import Link from "next/link";
import { Wordmark } from "./Masthead";

/** Footer set as a book’s colophon. */
export function Colophon() {
  return (
    <footer className="no-print relative z-10 mt-24">
      <div className="wrap"><div className="double-rule" /></div>
      <div className="wrap grid gap-10 py-12 md:grid-cols-12">
        <div className="md:col-span-4">
          <Wordmark size="sm" />
          <p className="mt-3 max-w-xs font-serif text-base text-graphite">Verification, not accusation. Every verdict is for a person to review.</p>
        </div>
        <div className="font-serif text-sm leading-relaxed text-graphite md:col-span-5">
          <p className="smallcaps mb-2 text-ink">Colophon</p>
          <p>
            Set in Fraunces, Source Serif 4, Instrument Sans and IBM Plex Mono, all under the SIL Open Font License. Bibliographic data
            from Crossref, OpenAlex and Semantic Scholar; open-access text via Unpaywall. Entailment by DeBERTa-v3 (MIT). Built by Madhavan P
            for SLAY HACKS 2026.
          </p>
          <p className="mt-2">Documents are deleted after 24 hours and are never used for training.</p>
        </div>
        <nav aria-label="Footer" className="md:col-span-3">
          <ul className="smallcaps space-y-2 text-ink">
            <li><Link href="/#how" className="hover:text-accent">How it works</Link></li>
            <li><Link href="/eval" className="hover:text-accent">Evaluation</Link></li>
            <li><Link href="/about" className="hover:text-accent">Principles &amp; limits</Link></li>
            <li><a href="https://github.com/Madhavan20906/Verity" target="_blank" rel="noopener noreferrer" className="hover:text-accent">Source on GitHub<span className="sr-only"> (opens in a new tab)</span></a></li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
