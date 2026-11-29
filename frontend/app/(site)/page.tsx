"use client";
import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function createJob(formData: FormData): Promise<string> {
  const res = await fetch(`${API}/api/jobs`, { method: "POST", body: formData });
  if (!res.ok) throw new Error((await res.json()).detail ?? "Failed to start job");
  return (await res.json()).job_id;
}

async function submitSample(n: number): Promise<string> {
  const res = await fetch(`${API}/api/samples/${n}/submit`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to start sample");
  return (await res.json()).job_id;
}

const STEPS = [
  {
    num: "01", label: "Existence", title: "Does it exist?",
    body: "The DOI, title, and authors are looked up across three major academic indexes. No match means the source likely never existed.",
    tags: ["crossref.org", "openalex.org", "semanticscholar.org"],
    icon: (
      <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
      </svg>
    ),
  },
  {
    num: "02", label: "Accuracy", title: "Is the metadata right?",
    body: "Title, authors, year, and venue are compared field-by-field against the indexed record. Each mismatch is flagged individually.",
    tags: ["title diff", "author match", "year / venue"],
    icon: (
      <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <path d="M9 12l2 2 4-4"/><path d="M21 12c0 4.97-4.03 9-9 9s-9-4.03-9-9 4.03-9 9-9 9 4.03 9 9z"/>
      </svg>
    ),
  },
  {
    num: "03", label: "Integrity", title: "Has it been retracted?",
    body: "Checks Crossref retraction links and Retraction Watch flags. Retracted papers are marked even if the metadata otherwise matches.",
    tags: ["crossref update-to", "retraction watch"],
    icon: (
      <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <path d="M12 9v4"/><path d="M12 17h.01"/>
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
      </svg>
    ),
  },
  {
    num: "04", label: "Semantics", title: "Does it support the claim?",
    body: "An NLI model and Gemini Flash judge whether the sentence citing this paper is actually supported by what the paper says.",
    tags: ["NLI model", "Gemini Flash", "abstract retrieval"],
    icon: (
      <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
      </svg>
    ),
  },
];

const VERDICTS = [
  { label: "Verified",     desc: "Source found. Metadata matches. Claim is supported.",   bg: "bg-verified-dim",     border: "border-verified/25",     dot: "bg-verified",     text: "text-verified" },
  { label: "Partial",      desc: "Source found, but one or more fields differ.",            bg: "bg-partial-dim",      border: "border-partial/25",      dot: "bg-partial",      text: "text-partial" },
  { label: "Contradicted", desc: "The source exists, but its content contradicts the claim.", bg: "bg-contradicted-dim", border: "border-contradicted/25", dot: "bg-contradicted", text: "text-contradicted" },
  { label: "Not Found",    desc: "No indexed match — source may have been fabricated.",    bg: "bg-not-found-dim",    border: "border-not-found/25",    dot: "bg-not-found",    text: "text-not-found" },
  { label: "Retracted",    desc: "Paper has been retracted. Cite with disclosure.",         bg: "bg-retracted-dim",    border: "border-retracted/25",    dot: "bg-retracted",    text: "text-retracted" },
  { label: "Unverifiable", desc: "Book, thesis, or report — not in indexed databases.",    bg: "bg-mismatch-dim",     border: "border-mismatch/25",     dot: "bg-mismatch",     text: "text-mismatch" },
];

const SAMPLES = [
  { n: 1, label: "Homework essay",  dot: "bg-verified" },
  { n: 2, label: "Metacognition",   dot: "bg-indigo" },
  { n: 3, label: "Fabricated refs", dot: "bg-not-found" },
];

const PREVIEW_CARDS = [
  {
    ref: "ref-01", verdict: "Verified",
    vClass: "text-verified bg-verified-dim border-verified/25", dot: "bg-verified", stripe: "bg-verified",
    title: "Visible learning: A synthesis of over 800 meta-analyses",
    meta: "Hattie, J. · Routledge · 2009",
    chips: [{ ok: true, label: "✓ Found on OpenAlex" }, { ok: true, label: "✓ Title matches" }, { ok: true, label: "✓ Not retracted" }],
  },
  {
    ref: "ref-07", verdict: "Not Found",
    vClass: "text-not-found bg-not-found-dim border-not-found/25", dot: "bg-not-found", stripe: "bg-not-found",
    title: "Effects of metacognitive strategy instruction on achievement (2018)",
    meta: "Chen, L. & Park, S. · Journal of Education Research",
    chips: [{ ok: false, label: "✗ No indexed match" }, { ok: false, label: "✗ Likely fabricated" }],
  },
  {
    ref: "ref-12", verdict: "Retracted",
    vClass: "text-retracted bg-retracted-dim border-retracted/25", dot: "bg-retracted", stripe: "bg-retracted",
    title: "Ego depletion: Is the active self a limited resource?",
    meta: "Baumeister, R.F. et al. · J. Personality & Social Psych. · 1998",
    chips: [{ ok: false, label: "⚠ Retracted 2021" }, { ok: true, label: "✓ Source found" }],
  },
];

const TRUST_SOURCES = ["Crossref", "OpenAlex", "Semantic Scholar", "Retraction Watch", "200M+ works indexed"];

export default function HomePage() {
  const router = useRouter();
  const [mode, setMode] = useState<"teacher" | "student">("teacher");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = useCallback(async () => {
    if (!file && !text.trim()) return;
    setLoading(true); setError("");
    try {
      const fd = new FormData();
      fd.append("mode", mode);
      if (file) fd.append("file", file);
      else fd.append("text", text.trim());
      router.push(`/check/${await createJob(fd)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setLoading(false);
    }
  }, [file, text, mode, router]);

  const runSample = useCallback(async (n: number) => {
    setLoading(true); setError("");
    try {
      router.push(`/check/${await submitSample(n)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start sample");
      setLoading(false);
    }
  }, [router]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) setFile(f);
  }, []);

  return (
    <div className="min-h-screen bg-bg relative overflow-x-hidden">

      {/* NAV */}
      <nav className="sticky top-0 z-50 border-b border-border/60 bg-bg/90 backdrop-blur-xl"
           style={{ backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)" }}>
        <div className="max-w-6xl mx-auto px-6 h-[62px] flex items-center">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo flex items-center justify-center">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M8 2L14 5.5V10.5L8 14L2 10.5V5.5L8 2Z" stroke="white" strokeWidth="1.5" strokeLinejoin="round"/>
                <circle cx="8" cy="8" r="2" fill="white"/>
              </svg>
            </div>
            <span className="font-display font-bold text-[17px] text-text-primary tracking-tight">Verity</span>
          </div>
          <div className="hidden md:flex items-center gap-7 ml-9">
            <a href="#how"      className="text-[13px] font-medium text-text-secondary hover:text-text-primary transition-colors duration-150">How it works</a>
            <a href="#verdicts" className="text-[13px] font-medium text-text-secondary hover:text-text-primary transition-colors duration-150">Verdicts</a>
            <Link href="/eval"  className="text-[13px] font-medium text-text-secondary hover:text-text-primary transition-colors duration-150">Benchmark</Link>
          </div>
          <div className="ml-auto">
            <a href="https://github.com/Madhavan20906/Verity" target="_blank" rel="noopener"
               className="inline-flex items-center gap-1.5 text-[12px] font-medium text-text-dim hover:text-text-secondary transition-colors px-3 py-1.5 border border-border rounded-lg hover:border-border-hi hover:bg-surface-hi">
              <svg viewBox="0 0 24 24" className="w-[13px] h-[13px] fill-current">
                <path d="M12 2C6.477 2 2 6.477 2 12c0 4.418 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.009-.868-.013-1.703-2.782.604-3.369-1.341-3.369-1.341-.454-1.155-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.741 0 .267.18.578.688.48C19.138 20.163 22 16.418 22 12c0-5.523-4.477-10-10-10z"/>
              </svg>
              GitHub
            </a>
          </div>
        </div>
      </nav>

      {/* HERO — split layout */}
      <section className="relative overflow-hidden pt-[90px] pb-[80px]">
        {/* animated orbs */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="orb-1 absolute rounded-full blur-[96px]"
               style={{ width: "65vw", height: "65vw", top: "-25%", left: "-15%", background: "#6366F1", opacity: 0.11 }} />
          <div className="orb-2 absolute rounded-full blur-[96px]"
               style={{ width: "38vw", height: "38vw", top: "5%", right: "-8%", background: "#7C3AED", opacity: 0.09 }} />
          <div className="orb-3 absolute rounded-full blur-[96px]"
               style={{ width: "22vw", height: "22vw", bottom: "0", left: "35%", background: "#22C55E", opacity: 0.06 }} />
          {/* fine line grid */}
          <div className="absolute inset-0" style={{
            backgroundImage: "linear-gradient(to right, rgba(40,50,80,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(40,50,80,0.4) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage: "radial-gradient(ellipse 85% 85% at 50% 40%, black 10%, transparent 75%)",
            WebkitMaskImage: "radial-gradient(ellipse 85% 85% at 50% 40%, black 10%, transparent 75%)",
            opacity: 0.35,
          }} />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-6 grid lg:grid-cols-2 gap-16 items-center">
          {/* Left: copy */}
          <div>
            <div className="enter-1 inline-flex items-center gap-2 px-3 py-1.5 rounded mb-6
                            border text-[11px] font-bold tracking-[0.12em] uppercase
                            text-indigo-hi border-indigo/35 bg-indigo-dim/60">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo animate-pulse" />
              SLAY HACKS 2026 · Live
            </div>

            <h1 className="enter-2 font-display font-bold text-text-primary leading-[1.08] mb-5"
                style={{ fontSize: "clamp(38px, 4.8vw, 60px)", letterSpacing: "-1.5px" }}>
              No more<br />
              <span className="text-indigo-hi">ghost citations.</span>
            </h1>

            <p className="enter-3 text-[16px] leading-[1.7] text-text-secondary mb-9 max-w-[460px]">
              Verity cross-checks every reference in your paper against 200M+ indexed works — then tells you if the source exists, the metadata is accurate, and whether it actually supports your claim.
            </p>

            <div className="enter-4 flex flex-wrap gap-3 mb-10">
              <button
                onClick={() => document.getElementById("upload")?.scrollIntoView({ behavior: "smooth" })}
                className="inline-flex items-center gap-2 px-6 py-3 bg-indigo hover:bg-indigo-hi text-white font-semibold text-sm rounded-xl transition-all duration-150 active:scale-[0.97]"
                style={{ boxShadow: "0 2px 8px -2px rgba(0,0,0,.35)" }}
              >
                Check my Essay
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M3 8h10M9 4l4 4-4 4"/>
                </svg>
              </button>
              <button
                onClick={() => runSample(2)}
                disabled={loading}
                className="inline-flex items-center gap-2 px-6 py-3 bg-surface-hi text-text-primary font-semibold text-sm rounded-xl border border-border hover:border-border-hi transition-all duration-150 active:scale-[0.97] disabled:opacity-50"
              >
                Try a Sample
              </button>
            </div>

            <div className="enter-5 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-[11px] font-semibold text-text-dim uppercase tracking-[0.1em]">Checks against</span>
              {["Crossref", "OpenAlex", "Semantic Scholar", "Retraction Watch"].map(db => (
                <span key={db} className="inline-flex items-center px-2.5 py-0.5 rounded border border-border bg-surface font-mono text-[11px] text-text-secondary">
                  {db}
                </span>
              ))}
            </div>
          </div>

          {/* Right: static preview cards */}
          <div className="flex flex-col gap-2.5">
            <div className="text-right font-mono text-[11px] text-text-dim mb-0.5">— sample output</div>
            {PREVIEW_CARDS.map((card, i) => (
              <div key={card.ref}
                   className="bg-surface border border-border rounded-xl overflow-hidden transition-all duration-200 hover:border-border-hi hover:shadow-card"
                   style={{ animation: `slideUp 500ms ${80 + i * 90}ms cubic-bezier(0.23,1,0.32,1) both` }}>
                <div className={`h-[2px] ${card.stripe}`} />
                <div className="p-3.5">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="font-mono text-[11px] text-text-dim bg-surface-hi px-2 py-0.5 rounded border border-border">
                      {card.ref}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold tracking-[0.1em] uppercase ${card.vClass}`}>
                      <span className={`w-[5px] h-[5px] rounded-full flex-shrink-0 ${card.dot}`} />
                      {card.verdict}
                    </span>
                  </div>
                  <p className="text-[13px] font-semibold text-text-primary mb-1 leading-snug">{card.title}</p>
                  <p className="font-mono text-[11px] text-text-secondary mb-2.5">{card.meta}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {card.chips.map((chip, j) => (
                      <span key={j}
                            className={`text-[11px] px-2 py-0.5 rounded border border-border bg-surface-hi ${chip.ok ? "text-verified" : "text-not-found"}`}>
                        {chip.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TRUST BAR */}
      <div className="border-y border-border bg-surface py-5">
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
          <span className="text-[11px] text-text-dim uppercase tracking-[0.1em] font-semibold">Cross-referenced against</span>
          {TRUST_SOURCES.map(item => (
            <span key={item} className="font-mono text-[12px] text-text-secondary">{item}</span>
          ))}
        </div>
      </div>

      {/* HOW IT WORKS */}
      <section id="how" className="max-w-6xl mx-auto px-6 py-24 scroll-mt-20">
        <p className="text-[11px] font-bold tracking-[0.18em] text-indigo uppercase mb-2.5">How it works</p>
        <h2 className="font-display font-bold text-text-primary mb-3"
            style={{ fontSize: "clamp(28px, 3.5vw, 40px)", letterSpacing: "-0.8px", lineHeight: 1.12 }}>
          Four checks. Every citation.
        </h2>
        <p className="text-[16px] text-text-secondary leading-[1.65] max-w-[520px] mb-14">
          A layered verification pipeline runs on every reference Verity finds in your document — from basic existence to semantic claim support.
        </p>

        <div className="grid sm:grid-cols-2 gap-3.5">
          {STEPS.map(s => (
            <div key={s.num}
                 className="bg-surface border border-border rounded-2xl p-7 relative overflow-hidden
                            transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card hover:border-border-hi group">
              <div className="absolute top-0 left-0 right-0 h-[2px] bg-indigo opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-indigo tracking-[0.15em] uppercase mb-5">
                {s.icon}
                {s.num} — {s.label}
              </div>
              <h3 className="font-display font-semibold text-[18px] text-text-primary tracking-tight mb-2">{s.title}</h3>
              <p className="text-[14px] text-text-secondary leading-relaxed mb-3.5">{s.body}</p>
              <div className="flex flex-wrap gap-1.5">
                {s.tags.map(tag => (
                  <span key={tag} className="font-mono text-[11px] text-text-dim bg-surface-hi px-2 py-0.5 rounded border border-border">{tag}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* VERDICTS */}
      <section id="verdicts" className="bg-surface py-24 scroll-mt-20">
        <div className="max-w-6xl mx-auto px-6">
          <p className="text-[11px] font-bold tracking-[0.18em] text-indigo uppercase mb-2.5 text-center">Verdicts</p>
          <h2 className="font-display font-bold text-text-primary text-center mb-3"
              style={{ fontSize: "clamp(28px, 3.5vw, 40px)", letterSpacing: "-0.8px", lineHeight: 1.12 }}>
            Six possible outcomes
          </h2>
          <p className="text-[16px] text-text-secondary leading-[1.65] max-w-[520px] mx-auto text-center mb-14">
            Every citation receives one of these verdicts. Each has a specific meaning you can act on.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {VERDICTS.map(v => (
              <div key={v.label}
                   className={`${v.bg} border ${v.border} rounded-xl p-5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-card`}>
                <div className={`flex items-center gap-2 text-[11px] font-bold tracking-[0.15em] uppercase mb-2 ${v.text}`}>
                  <span className={`w-[7px] h-[7px] rounded-full flex-shrink-0 ${v.dot}`} />
                  {v.label}
                </div>
                <p className="text-[13px] text-text-secondary leading-relaxed">{v.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA / UPLOAD */}
      <section id="upload" className="py-24 relative overflow-hidden scroll-mt-20">
        <div className="absolute inset-0 pointer-events-none"
             style={{ background: "radial-gradient(ellipse 55% 65% at 50% 100%, rgba(99,102,241,0.08), transparent 70%)" }} />
        <div className="relative z-10 max-w-6xl mx-auto px-6">
          <p className="text-[11px] font-bold tracking-[0.18em] text-indigo uppercase mb-2.5 text-center">Get started</p>
          <h2 className="font-display font-bold text-text-primary text-center mb-3"
              style={{ fontSize: "clamp(28px, 3.5vw, 40px)", letterSpacing: "-0.8px", lineHeight: 1.12 }}>
            Upload your essay.<br />Get results in under a minute.
          </h2>
          <p className="text-[16px] text-text-secondary text-center max-w-[400px] mx-auto mb-10">
            PDF, DOCX, or paste plain text. No account needed.
          </p>

          {/* Mode selector */}
          <div className="flex gap-2 mb-5 justify-center">
            {(["teacher", "student"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                      className={`px-5 py-2 rounded-lg text-sm font-semibold capitalize transition-all duration-150 ${
                        mode === m
                          ? "bg-indigo text-white"
                          : "bg-surface-hi text-text-secondary border border-border hover:border-border-hi"
                      }`}>
                {m}
              </button>
            ))}
          </div>

          {/* Drop zone */}
          <div
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => !file && fileRef.current?.click()}
            className={`relative max-w-[480px] mx-auto rounded-2xl p-10 text-center transition-all duration-200 bg-surface ${
              file ? "" : "cursor-pointer"
            } ${dragging ? "upload-border-hover bg-indigo/5" : "upload-border"}`}
          >
            <input ref={fileRef} type="file" accept=".pdf,.docx,.txt" className="hidden"
                   onChange={e => e.target.files?.[0] && setFile(e.target.files[0])} />

            {file ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-indigo-dim flex items-center justify-center text-indigo text-lg">📄</div>
                  <div className="text-left">
                    <p className="font-semibold text-text-primary text-sm">{file.name}</p>
                    <p className="font-mono text-xs text-text-dim">{(file.size / 1024).toFixed(0)} KB</p>
                  </div>
                </div>
                <button onClick={e => { e.stopPropagation(); setFile(null); }}
                        className="text-text-dim hover:text-text-secondary transition-colors p-1 text-lg leading-none">
                  ✕
                </button>
              </div>
            ) : (
              <>
                <div className="w-14 h-14 rounded-2xl bg-indigo-dim border border-indigo/30 flex items-center justify-center mx-auto mb-4">
                  <svg className="w-6 h-6 text-indigo" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                </div>
                <p className="font-semibold text-text-primary mb-1.5">Drop your essay here</p>
                <p className="text-sm text-text-dim">PDF · DOCX · TXT — up to 10 MB · 15,000 words</p>
              </>
            )}
          </div>

          {/* Text paste */}
          {!file && (
            <textarea value={text} onChange={e => setText(e.target.value)}
                      placeholder="…or paste your essay text here"
                      rows={5}
                      className="mt-3 max-w-[480px] w-full mx-auto block rounded-xl bg-surface border border-border hover:border-border-hi focus:border-indigo/50 text-text-secondary placeholder:text-text-dim text-sm p-4 resize-none outline-none transition-colors duration-150" />
          )}

          {error && (
            <div className="max-w-[480px] mx-auto mt-3 rounded-xl bg-contradicted-dim border border-contradicted/30 px-4 py-3 text-sm text-contradicted animate-fade-in">
              {error}
            </div>
          )}

          <button onClick={submit}
                  disabled={loading || (!file && !text.trim())}
                  className="mt-4 max-w-[480px] w-full mx-auto flex items-center justify-center gap-2 py-3.5 rounded-xl bg-indigo hover:bg-indigo-hi text-white font-semibold text-sm transition-all duration-150 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed">
            {loading ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Starting…
              </>
            ) : "Verify Citations →"}
          </button>

          {/* Sample buttons */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs text-text-dim">or try a sample —</span>
            {SAMPLES.map(s => (
              <button key={s.n} onClick={() => runSample(s.n)} disabled={loading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-hi border border-border hover:border-border-hi text-xs text-text-secondary font-medium transition-all duration-150 disabled:opacity-50">
                <span className={`w-[7px] h-[7px] rounded-full ${s.dot}`} />
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-border bg-surface">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-xs text-text-dim">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-indigo flex items-center justify-center flex-shrink-0">
              <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                <path d="M8 2L14 5.5V10.5L8 14L2 10.5V5.5L8 2Z" stroke="white" strokeWidth="1.5" strokeLinejoin="round"/>
              </svg>
            </div>
            Built by <span className="text-text-secondary font-medium mx-1">Madhavan P</span> for SLAY HACKS 2026
          </div>
          <span>Verity checks citations, not people.</span>
        </div>
      </footer>
    </div>
  );
}
