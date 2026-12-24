"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { createJob } from "@/lib/api";
import { EASE_ENTER } from "@/lib/motion";

const MODES = [
  { id: "teacher", label: "Teacher", note: "Findings for marking, each with its evidence." },
  { id: "student", label: "Student", note: "Adds plain-language notes on how to fix each one." },
] as const;
const ACCEPT = ".pdf,.docx,.txt";
const MAX_BYTES = 10 * 1024 * 1024;

/** An empty ruled sheet that takes a file or pasted text. */
export function UploadSheet() {
  const router = useRouter();
  const [mode, setMode] = useState<"teacher" | "student">("teacher");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waking, setWaking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const pick = (f: File | undefined) => {
    setError(null);
    if (!f) return;
    if (!/\.(pdf|docx|txt)$/i.test(f.name)) { setError("Verity reads PDF, Word (.docx) and plain-text files."); return; }
    if (f.size > MAX_BYTES) { setError("That file is over 10 MB. Try exporting the essay without images."); return; }
    setFile(f);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file && !text.trim()) { setError("Add a file or paste the essay first."); return; }
    setBusy(true); setError(null);
    const wake = setTimeout(() => setWaking(true), 5000); // free Render instance sleeps when idle
    try {
      const fd = new FormData();
      fd.append("mode", mode);
      if (file) fd.append("file", file); else fd.append("text", text.trim());
      router.push(`/check/${await createJob(fd)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verity couldn’t start the check.");
      setBusy(false);
    } finally {
      clearTimeout(wake);
      setWaking(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-10 lg:grid-cols-12" noValidate>
      <div className="lg:col-span-4">
        <fieldset>
          <legend className="smallcaps text-graphite">Who is checking?</legend>
          <div className="mt-3 flex gap-6 border-b border-rule" role="radiogroup">
            {MODES.map((m) => (
              <label key={m.id} className={`relative cursor-pointer pb-2 font-display text-lg ${mode === m.id ? "text-ink" : "text-graphite hover:text-ink"}`}>
                <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} className="peer sr-only" />
                <span className="rounded-sm peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">{m.label}</span>
                {mode === m.id && <motion.span layoutId="upload-mode" className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" transition={{ duration: 0.24, ease: EASE_ENTER }} />}
              </label>
            ))}
          </div>
          <p className="mt-3 font-serif text-base text-graphite">{MODES.find((m) => m.id === mode)!.note}</p>
        </fieldset>
        <p className="mt-8 text-sm text-graphite">Deleted after 24 hours · Never used for training · Delete it yourself any time from the report.</p>
      </div>

      <div className="lg:col-span-8">
        <label
          htmlFor="manuscript-file"
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
          className={`sheet relative block cursor-pointer px-6 py-10 text-center transition-[box-shadow,transform] duration-200 ease-enter md:px-10 ${over ? "-translate-y-0.5" : ""}`}
          style={{
            backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 31px, rgb(var(--rule) / 0.7) 31px 32px)",
            outline: `1.5px dashed rgb(var(${over ? "--accent" : "--rule-strong"}))`,
            outlineOffset: "-10px",
          }}
        >
          <input
            ref={input}
            id="manuscript-file"
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          {file ? (
            <span className="block">
              <span className="smallcaps text-graphite">Ready to check</span>
              <span className="mt-2 block break-all font-display text-xl">{file.name}</span>
              <span className="mono mt-1 block text-xs text-graphite">{(file.size / 1024).toFixed(0)} KB</span>
            </span>
          ) : (
            <span className="block">
              <span className="block font-display text-xl">Drop the manuscript here</span>
              <span className="mt-2 block font-serif text-base text-graphite">or <span className="text-ink underline">choose a file</span>: PDF, Word or plain text, up to 10 MB</span>
            </span>
          )}
        </label>
        {file && (
          <button type="button" className="btn-ghost mt-2" onClick={() => { setFile(null); if (input.current) input.current.value = ""; }}>Remove file</button>
        )}

        {!file && (
          <div className="mt-8">
            <label htmlFor="manuscript-text" className="smallcaps text-graphite">Or paste the text, reference list included</label>
            <textarea
              id="manuscript-text"
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="field mt-1 resize-y leading-[32px]"
              style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 31px, rgb(var(--rule)) 31px 32px)", backgroundAttachment: "local", borderBottom: 0 }}
              placeholder="Paste the essay…"
            />
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-5">
          <button type="submit" className="btn-primary" disabled={busy}>
            <span className="btn-label">{busy ? "Starting the check…" : "Check citations"}</span>
          </button>
          {waking && (
            <p role="status" className="font-serif text-base text-graphite">
              Waking the free server, this can take about a minute. <a href="#desk-title" className="text-ink underline">Open a sample</a> in the meantime.
            </p>
          )}
          {error && <p role="alert" className="font-serif text-base" style={{ color: "rgb(var(--v-notfound))" }}>{error}</p>}
        </div>
      </div>
    </form>
  );
}
