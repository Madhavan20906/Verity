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
  { icon: "🔍", num: "01", title: "Exists?",           body: "Looked up against Crossref,\nOpenAlex & Semantic Scholar", accent: "indigo" },
  { icon: "✓",  num: "02", title: "Accurate?",          body: "Title, authors, year & venue\nchecked against indexed record", accent: "verified" },
  { icon: "⚠",  num: "03", title: "Not retracted?",     body: "Crossref retraction links &\nRetraction Watch via OpenAlex", accent: "retracted" },
  { icon: "📄", num: "04", title: "Supports the claim?", body: "NLI + Gemini Flash judge whether\nyour sentence is backed by evidence", accent: "indigo" },
];

const VERDICTS = [
  { label: "VERIFIED",     desc: "Source found, metadata matches",       border: "border-verified/25",     bg: "bg-verified-dim",     dot: "bg-verified",     text: "text-verified" },
  { label: "PARTIAL",      desc: "Found but details differ",              border: "border-partial/25",      bg: "bg-partial-dim",      dot: "bg-partial",      text: "text-partial" },
  { label: "CONTRADICTED", desc: "Evidence contradicts the claim",        border: "border-contradicted/25", bg: "bg-contradicted-dim", dot: "bg-contradicted", text: "text-contradicted" },
  { label: "NOT FOUND",    desc: "No indexed match — likely fabricated",  border: "border-not-found/25",    bg: "bg-not-found-dim",    dot: "bg-not-found",    text: "text-not-found" },
  { label: "RETRACTED",    desc: "Paper has been retracted",              border: "border-retracted/25",    bg: "bg-retracted-dim",    dot: "bg-retracted",    text: "text-retracted" },
  { label: "UNVERIFIABLE", desc: "Book / thesis / report",                border: "border-mismatch/25",     bg: "bg-mismatch-dim",     dot: "bg-mismatch",     text: "text-mismatch" },
];

const SAMPLES = [
  { n: 1, label: "Homework essay",  dot: "bg-verified" },
  { n: 2, label: "Metacognition",   dot: "bg-indigo" },
  { n: 3, label: "Fabricated refs", dot: "bg-not-found" },
];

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

  const accentBar = (a: string) =>
    a === "verified" ? "bg-verified" : a === "retracted" ? "bg-retracted" : "bg-indigo";
  const accentText = (a: string) =>
    a === "verified" ? "text-verified" : a === "retracted" ? "text-retracted" : "text-indigo";
  const accentIconBg = (a: string) =>
    a === "verified" ? "bg-verified/10 text-verified" : a === "retracted" ? "bg-retracted/10 text-retracted" : "bg-indigo/10 text-indigo";

  return (
    <div className="min-h-screen bg-bg relative">
      {/* Ambient glows — behind content */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-[1]">
        <div className="absolute top-[-15%] left-[15%] w-[65vw] h-[65vw] bg-indigo/[0.08] rounded-full blur-[160px]" />
        <div className="absolute top-[5%] right-[5%] w-[35vw] h-[35vw] bg-mismatch/[0.05] rounded-full blur-[120px]" />
        <div className="absolute bottom-[10%] left-[5%] w-[25vw] h-[25vw] bg-verified/[0.04] rounded-full blur-[100px]" />
      </div>

      {/* NAV */}
      <nav className="sticky top-0 z-50 border-b border-border/60 bg-bg/90 backdrop-blur-xl relative"
           style={{ backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)" }}>
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center gap-8">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo flex items-center justify-center shadow-glow">
              <span className="text-white font-extrabold text-sm">V</span>
            </div>
            <span className="font-bold text-lg text-text-primary tracking-tight">Verity</span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm text-text-secondary">
            <a href="#how"      className="hover:text-text-primary transition-colors duration-150">How it works</a>
            <a href="#verdicts" className="hover:text-text-primary transition-colors duration-150">Verdicts</a>
            <Link href="/eval"  className="hover:text-text-primary transition-colors duration-150">Benchmark</Link>
          </div>
          <div className="ml-auto">
            <a
              href="https://github.com/Madhavan20906/Verity"
              target="_blank" rel="noopener"
              className="text-xs text-text-dim hover:text-text-secondary transition-colors flex items-center gap-1.5"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current"><path d="M12 2C6.477 2 2 6.477 2 12c0 4.418 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.009-.868-.013-1.703-2.782.604-3.369-1.341-3.369-1.341-.454-1.155-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.741 0 .267.18.578.688.48C19.138 20.163 22 16.418 22 12c0-5.523-4.477-10-10-10z"/></svg>
              GitHub
            </a>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="relative pt-20 pb-10 text-center px-4 z-10">
        <div className="enter-1 inline-flex items-center gap-2 rounded-full px-4 py-1.5 bg-indigo-dim border border-indigo/20 text-indigo text-xs font-semibold tracking-[0.18em] uppercase mb-8">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo animate-pulse" />
          SLAY HACKS 2026
        </div>

        <h1 className="enter-2 text-5xl sm:text-6xl lg:text-[72px] font-extrabold leading-[1.1] tracking-tight mb-6 text-text-primary">
          Every Citation,{" "}
          <span className="gradient-text text-glow">Checked Against</span>
          <br />the Source.
        </h1>

        <p className="enter-3 text-lg text-text-secondary max-w-2xl mx-auto leading-relaxed mb-10">
          Verity cross-checks every reference against Crossref, OpenAlex, and Semantic Scholar —
          then judges whether each claim is actually supported by the paper it cites.
        </p>

        <div className="enter-4 flex flex-wrap items-center justify-center gap-4 mb-12">
          <button
            onClick={() => document.getElementById("upload")?.scrollIntoView({ behavior: "smooth" })}
            className="relative flex items-center gap-2 px-8 py-4 bg-indigo hover:bg-indigo-hi text-white font-semibold rounded-xl shadow-indigo transition-all duration-150 active:scale-[0.97] ring-pulse overflow-visible"
          >
            Check my Essay <span>→</span>
          </button>
          <button
            onClick={() => runSample(2)}
            disabled={loading}
            className="flex items-center gap-2 px-8 py-4 glass hover:bg-surface-hi text-text-primary font-semibold rounded-xl transition-all duration-150 active:scale-[0.97] disabled:opacity-50"
          >
            Try a Sample
          </button>
        </div>

        {error && (
          <div className="max-w-lg mx-auto mb-6 rounded-xl bg-contradicted-dim border border-contradicted/30 px-4 py-3 text-sm text-contradicted text-left animate-fade-in">
            {error}
          </div>
        )}
      </section>

      {/* UPLOAD ZONE */}
      <section id="upload" className="max-w-3xl mx-auto px-4 pb-20 relative z-10">
        {/* Mode selector */}
        <div className="flex gap-2 mb-4 justify-center">
          {(["teacher", "student"] as const).map(m => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-5 py-2 rounded-lg text-sm font-semibold capitalize transition-all duration-150 ${
                mode === m
                  ? "bg-indigo text-white shadow-indigo"
                  : "bg-surface-hi text-text-secondary border border-border hover:border-border-hi"
              }`}
            >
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
          className={`relative rounded-2xl p-8 text-center transition-all duration-200 bg-surface ${
            file ? "" : "cursor-pointer"
          } ${dragging ? "upload-border-hover bg-indigo/5 scale-[1.01]" : "upload-border"}`}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.txt"
            className="hidden"
            onChange={e => e.target.files?.[0] && setFile(e.target.files[0])}
          />

          {file ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-indigo-dim flex items-center justify-center text-indigo text-lg">📄</div>
                <div className="text-left">
                  <p className="font-semibold text-text-primary text-sm">{file.name}</p>
                  <p className="text-xs text-text-dim">{(file.size / 1024).toFixed(0)} KB</p>
                </div>
              </div>
              <button
                onClick={e => { e.stopPropagation(); setFile(null); }}
                className="text-text-dim hover:text-text-secondary transition-colors p-1 text-lg leading-none"
              >✕</button>
            </div>
          ) : (
            <>
              <div className="w-14 h-14 rounded-full bg-indigo-dim border border-indigo/20 flex items-center justify-center mx-auto mb-4">
                <svg className="w-6 h-6 text-indigo" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
              </div>
              <p className="font-semibold text-text-primary mb-1">Drop your PDF, DOCX, or paste text below</p>
              <p className="text-xs text-text-dim mt-1">Supports PDF · DOCX · TXT  ·  Max 10 MB  ·  Up to 15,000 words</p>
            </>
          )}
        </div>

        {/* Text paste */}
        {!file && (
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="…or paste your essay text here"
            rows={6}
            className="mt-3 w-full rounded-xl bg-surface border border-border hover:border-border-hi focus:border-indigo/50 text-text-secondary placeholder:text-text-dim text-sm p-4 resize-none outline-none transition-colors duration-150"
          />
        )}

        <button
          onClick={submit}
          disabled={loading || (!file && !text.trim())}
          className="mt-4 w-full py-4 rounded-xl bg-indigo hover:bg-indigo-hi text-white font-semibold text-sm shadow-indigo transition-all duration-150 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none flex items-center justify-center gap-2"
        >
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

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs text-text-dim">Or try a sample →</span>
          {SAMPLES.map(s => (
            <button
              key={s.n}
              onClick={() => runSample(s.n)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-hi border border-border hover:border-border-hi text-xs text-text-secondary font-medium transition-all duration-150 disabled:opacity-50"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
              {s.label}
            </button>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="max-w-6xl mx-auto px-4 py-20 scroll-mt-20 relative z-10">
        <p className="text-xs font-bold tracking-[0.2em] text-indigo text-center uppercase mb-3">How it works</p>
        <h2 className="text-4xl font-bold text-center text-text-primary mb-14">Four checks. Every citation.</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS.map(s => (
            <div
              key={s.num}
              className="rounded-2xl bg-surface border border-border p-6 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card hover:border-border-hi"
            >
              <div className={`absolute top-0 left-0 right-0 h-[3px] ${accentBar(s.accent)}`} />
              <p className={`text-[10px] font-bold tracking-[0.15em] uppercase mb-4 ${accentText(s.accent)}`}>{s.num}</p>
              <div className={`w-11 h-11 rounded-full flex items-center justify-center text-xl mb-4 ${accentIconBg(s.accent)}`}>
                {s.icon}
              </div>
              <h3 className="font-semibold text-text-primary text-lg mb-2">{s.title}</h3>
              <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-line">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* VERDICT LEGEND */}
      <section id="verdicts" className="max-w-6xl mx-auto px-4 pb-24 scroll-mt-20 relative z-10">
        <h2 className="text-3xl font-bold text-center text-text-primary mb-10">Verdict legend</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {VERDICTS.map(v => (
            <div key={v.label} className={`flex items-start gap-3 rounded-xl p-4 border ${v.border} ${v.bg}`}>
              <span className={`w-2.5 h-2.5 rounded-full mt-[3px] shrink-0 ${v.dot}`} />
              <div>
                <p className={`text-xs font-bold tracking-wider uppercase ${v.text}`}>{v.label}</p>
                <p className="text-sm text-text-secondary mt-0.5">{v.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-border bg-surface relative z-10">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-dim">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-indigo flex items-center justify-center">
              <span className="text-white font-bold text-[9px]">V</span>
            </div>
            <span>Built by <span className="text-text-secondary font-medium">Madhavan P</span> for SLAY HACKS 2026</span>
          </div>
          <span>Verity checks citations, not people.</span>
        </div>
      </footer>
    </div>
  );
}
