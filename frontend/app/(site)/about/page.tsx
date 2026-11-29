import Link from "next/link";

export default function About() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <nav className="mb-10">
        <Link href="/" className="text-sm text-ink-muted hover:text-ink">← Back</Link>
      </nav>

      <h1 className="font-display text-4xl font-semibold">About Verity</h1>

      <section className="mt-10 prose prose-sm max-w-none">
        <h2>Responsible AI principles</h2>
        <ul>
          <li><strong>Verification, not accusation.</strong> Verity checks sources. It never judges authorship or intent. A flagged citation may be an honest mistake.</li>
          <li><strong>Evidence or abstain.</strong> Every support verdict has a verified quote from the source. If there&apos;s no evidence, Verity says &ldquo;Can&apos;t verify&rdquo;.</li>
          <li><strong>Humans decide.</strong> Results are for review; teachers can mark agree/override; nothing is automatic.</li>
          <li><strong>Fair by design.</strong> No AI-text detection (biased against non-native writers). Same checks for everyone.</li>
          <li><strong>Transparent limits.</strong> See limitations below.</li>
        </ul>

        <h2>Limitations</h2>
        <ul>
          <li>Index coverage is weaker for non-English, older, humanities and regional journals, and for books.</li>
          <li>Paywalled papers are checked against abstracts only; confidence is capped at medium and labeled as such.</li>
          <li>NLI and LLM can misjudge nuanced or highly technical claims.</li>
          <li>Numeric and footnote citation styles are better supported than exotic styles.</li>
          <li>Superscript citations in PDFs may be missed.</li>
          <li>Scanned PDFs (no selectable text) are not supported.</li>
          <li>External API outages reduce coverage; a banner shows when sources are degraded.</li>
        </ul>

        <h2>Privacy</h2>
        <p>Documents are processed for the check, stored for at most 24 hours, deletable instantly, and never used for training. Logs hold job IDs and timings only. The scholarly API cache contains no user content.</p>

        <h2>Third-party services</h2>
        <p>See <a href="https://github.com/Madhavan20906/verity/blob/main/THIRD_PARTY.md" target="_blank" rel="noopener">THIRD_PARTY.md</a> for the full list of APIs, models and licenses.</p>

        <h2>Author</h2>
        <p>Built by <strong>Madhavan P</strong>, 3rd-year CSE student, Chennai Institute of Technology, for SLAY HACKS 2026.</p>
      </section>
    </main>
  );
}
