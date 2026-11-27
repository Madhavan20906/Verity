import { Upload, BookOpen, GraduationCap, FileText } from "lucide-react";

export default function Home() {
  return (
    <main className="flex flex-col items-center px-4 pb-20">
      {/* Nav */}
      <nav className="w-full max-w-5xl flex items-center justify-between py-5">
        <span className="font-display text-xl font-semibold tracking-tight">Verity</span>
        <div className="flex gap-6 text-sm text-ink-muted">
          <a href="/about" className="hover:text-ink transition-colors">About</a>
          <a href="/eval" className="hover:text-ink transition-colors">Evaluation</a>
        </div>
      </nav>

      {/* Hero */}
      <section className="mt-16 text-center max-w-2xl">
        <h1 className="font-display text-4xl sm:text-5xl font-semibold leading-tight">
          Every citation,<br />checked against the source.
        </h1>
        <p className="mt-5 text-lg text-ink-muted leading-relaxed">
          Verity checks that each reference exists, is accurate, isn&apos;t retracted,
          and actually supports the sentence it&apos;s cited for — with the evidence to prove it.
        </p>
      </section>

      {/* Sample buttons */}
      <section className="mt-10 flex flex-wrap justify-center gap-3">
        {[
          { n: 1, label: "Student essay (mixed issues)", icon: GraduationCap },
          { n: 2, label: "Clean literature review", icon: BookOpen },
          { n: 3, label: "LLM-generated essay", icon: FileText },
        ].map(({ n, label, icon: Icon }) => (
          <button
            key={n}
            className="flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-medium shadow-sm transition-transform active:scale-[0.97] hover:border-ink/30"
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </section>

      {/* Upload */}
      <section className="mt-10 w-full max-w-xl">
        <div className="rounded-2xl border-2 border-dashed border-ink/15 bg-white p-8 text-center transition-colors hover:border-accent/50">
          <Upload className="mx-auto mb-3 text-ink-muted" size={24} />
          <p className="text-sm font-medium">Drop a PDF or DOCX, or paste your essay below</p>
          <p className="mt-1 text-xs text-ink-muted">Max 10 MB · 15,000 words · 80 references</p>
          <textarea
            className="mt-4 w-full rounded-xl border border-ink/10 bg-paper p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-accent/40"
            rows={6}
            placeholder="Paste essay text here…"
          />
          <div className="mt-4 flex items-center justify-between">
            <div className="flex gap-3 text-xs text-ink-muted">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="mode" value="teacher" defaultChecked className="accent-accent" />
                Teacher
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="mode" value="student" className="accent-accent" />
                Student
              </label>
            </div>
            <button className="rounded-full bg-accent px-6 py-2 text-sm font-semibold text-white transition-transform active:scale-[0.97] hover:bg-accent/90">
              Check citations
            </button>
          </div>
        </div>
        <p className="mt-3 text-center text-xs text-ink-muted">
          Deleted after 24 hours. Never used for training.
        </p>
      </section>

      {/* How it works */}
      <section className="mt-20 w-full max-w-3xl">
        <h2 className="font-display text-2xl font-semibold text-center">How it works</h2>
        <div className="mt-8 grid sm:grid-cols-4 gap-6 text-sm text-center">
          {[
            { step: "1", title: "Parse", body: "Extracts and structures every reference and in-text citation." },
            { step: "2", title: "Resolve", body: "Looks up each source in Crossref, OpenAlex, and Semantic Scholar." },
            { step: "3", title: "Retrieve", body: "Fetches open-access full text; falls back to the abstract." },
            { step: "4", title: "Judge", body: "NLI + an LLM verify every claim with a quote from the source." },
          ].map(({ step, title, body }) => (
            <div key={step} className="flex flex-col items-center gap-2">
              <span className="font-display text-3xl font-semibold text-accent">{step}</span>
              <span className="font-medium">{title}</span>
              <span className="text-ink-muted">{body}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
