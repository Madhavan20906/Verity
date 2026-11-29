"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { submitSample } from "@/lib/api";

export function HeroActions() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setError(null);
    try { router.push(`/check/${await submitSample(1, "teacher")}`); }
    catch (e) { setError(e instanceof Error ? e.message : "Verity couldn’t open the sample."); setBusy(false); }
  };
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-7 gap-y-4">
        <button type="button" onClick={run} disabled={busy} className="btn-primary h-11 px-6">
          <span className="btn-label">{busy ? "Opening the sample…" : "Check a sample essay"}</span>
        </button>
        <a href="#submit" className="btn-text">Upload your own</a>
      </div>
      {error && <p role="alert" className="mt-3 font-serif text-base" style={{ color: "rgb(var(--v-notfound))" }}>{error}</p>}
    </div>
  );
}
