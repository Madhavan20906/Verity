"use client";
import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Upload, BookOpen, GraduationCap, FileText, AlertCircle } from "lucide-react";
import { createJob } from "@/lib/api";
import { clsx } from "clsx";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function submitSample(n: number, mode: string): Promise<{ job_id: string }> {
  const res = await fetch(`${API}/api/samples/${n}/submit?mode=${mode}`, { method: "POST" });
  if (!res.ok) throw new Error((await res.json())?.detail ?? "Failed to load sample");
  return res.json();
}

export default function Home() {
  const router = useRouter();
  const [mode, setMode] = useState<"teacher" | "student">("teacher");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = useCallback(async (overrideFile?: File, overrideText?: string) => {
    setError(null);
    const fd = new FormData();
    fd.append("mode", mode);
    const f = overrideFile ?? file;
    const t = overrideText ?? text;
    if (f) fd.append("file", f);
    else if (t.trim()) fd.append("text", t);
    else { setError("Add an essay — paste text or drop a file."); return; }
    setLoading(true);
    try {
      const { job_id } = await createJob(fd);
      router.push(`/check/${job_id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setLoading(false);
    }
  }, [mode, file, text, router]);

  const loadSample = useCallback(async (n: number) => {
    setError(null);
    setLoading(true);
    try {
      const { job_id } = await submitSample(n, mode);
      router.push(`/check/${job_id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load sample.");
      setLoading(false);
    }
  }, [mode, router]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) { setFile(f); setText(""); }
  }, []);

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
          { n: 2, label: "Clean literature review",      icon: BookOpen },
          { n: 3, label: "LLM-generated essay",          icon: FileText },
        ].map(({ n, label, icon: Icon }) => (
          <button
            key={n}
            onClick={() => loadSample(n)}
            disabled={loading}
            className="flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-medium shadow-sm transition-transform active:scale-[0.97] hover:border-ink/30 disabled:opacity-50"
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </section>

      {/* Upload */}
      <section className="mt-10 w-full max-w-xl">
        <div
          className={clsx(
            "rounded-2xl border-2 border-dashed bg-white p-8 text-center transition-colors",
            dragging ? "border-accent/60 bg-accent/5" : "border-ink/15 hover:border-accent/50",
          )}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.txt"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setText(""); } }}
          />
          <button onClick={() => fileRef.current?.click()} className="mx-auto block">
            <Upload className="mx-auto mb-3 text-ink-muted" size={24} />
          </button>
          {file ? (
            <div className="text-sm font-medium text-accent">{file.name}</div>
          ) : (
            <>
              <p className="text-sm font-medium">Drop a PDF or DOCX, or paste your essay below</p>
              <p className="mt-1 text-xs text-ink-muted">Max 10 MB · 15,000 words · 80 references</p>
            </>
          )}
          {!file && (
            <textarea
              className="mt-4 w-full rounded-xl border border-ink/10 bg-paper p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-accent/40"
              rows={6}
              placeholder="Paste essay text here…"
              value={text}
              onChange={(e) => { setText(e.target.value); setFile(null); }}
            />
          )}
          {file && (
            <button
              onClick={() => setFile(null)}
              className="mt-2 text-xs text-ink-muted underline underline-offset-2"
            >
              Remove file
            </button>
          )}
          <div className="mt-4 flex items-center justify-between">
            <div className="flex gap-3 text-xs text-ink-muted">
              {(["teacher", "student"] as const).map(m => (
                <label key={m} className="flex items-center gap-1.5 cursor-pointer capitalize">
                  <input
                    type="radio" name="mode" value={m}
                    checked={mode === m}
                    onChange={() => setMode(m)}
                    className="accent-accent"
                  />
                  {m}
                </label>
              ))}
            </div>
            <button
              onClick={() => submit()}
              disabled={loading}
              className="rounded-full bg-accent px-6 py-2 text-sm font-semibold text-white transition-transform active:scale-[0.97] hover:bg-accent/90 disabled:opacity-60"
            >
              {loading ? "Submitting…" : "Check citations"}
            </button>
          </div>
        </div>
        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle size={15} />
            {error}
          </div>
        )}
        <p className="mt-3 text-center text-xs text-ink-muted">
          Deleted after 24 hours. Never used for training.
        </p>
      </section>

      {/* How it works */}
      <section className="mt-20 w-full max-w-3xl">
        <h2 className="font-display text-2xl font-semibold text-center">How it works</h2>
        <div className="mt-8 grid sm:grid-cols-4 gap-6 text-sm text-center">
          {[
            { step: "1", title: "Parse",   body: "Extracts and structures every reference and in-text citation." },
            { step: "2", title: "Resolve", body: "Looks up each source in Crossref, OpenAlex, and Semantic Scholar." },
            { step: "3", title: "Retrieve",body: "Fetches open-access full text; falls back to the abstract." },
            { step: "4", title: "Judge",   body: "NLI + an LLM verify every claim with a quote from the source." },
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
