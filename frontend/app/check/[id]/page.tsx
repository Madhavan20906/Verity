"use client";
import { useReduced } from "@/lib/useReduced";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Masthead } from "@/components/Masthead";
import { VerdictMark } from "@/components/marks/Marks";
import { EssayView, type ClaimEvent } from "@/components/manuscript/EssayView";
import { Bibliography } from "@/components/manuscript/Bibliography";
import { Minimap } from "@/components/manuscript/Minimap";
import { useClaimGeometry, useMedia } from "@/components/manuscript/useGeometry";
import { Dossier, matchesSlip } from "@/components/dossier/Dossier";
import { DossierSheet } from "@/components/dossier/DossierSheet";
import { PendingSlip } from "@/components/dossier/SourceSlip";
import { LedgerLine } from "@/components/ledger/LedgerLine";
import { VerdictSpectrum } from "@/components/ledger/VerdictSpectrum";
import { EvidenceThread, type ThreadPair } from "@/components/thread/EvidenceThread";
import { ShortcutSheet } from "@/components/command/ShortcutSheet";
import { useHotkeys } from "@/components/command/useHotkeys";
import type { PaletteItem } from "@/components/command/CommandPalette";
import { deleteJob, getJob, jobEventsUrl, submitSample } from "@/lib/api";
import { replaySample, sampleNumber } from "@/lib/localSample";
import { subscribeToJob } from "@/lib/sse";
import { EASE_ENTER } from "@/lib/motion";
import {
  fieldLabel,
  EMPTY_LIVE, buildClaims, buildManuscript, byRefNumber, bySeverity, ledgerCounts, slipVerdict,
  type ClaimView, type LiveState,
} from "@/lib/report";
import type { ClaimSpan, Job, LocalReview, SourceVerdict, SupportResult } from "@/lib/types";
import { LEDGER, SOURCE_NAME, VERDICTS, describeVerdict, pigment, type Verdict } from "@/lib/verdicts";

const CommandPalette = dynamic(() => import("@/components/command/CommandPalette"), { ssr: false });

type Focus = { kind: "claim" | "ref"; id: string };
type Phase = "loading" | "streaming" | "done" | "error" | "missing";

function useLocalReviews(jobId: string) {
  const key = `verity.reviews.${jobId}`;
  const [reviews, setReviews] = useState<Record<string, LocalReview>>({});
  useEffect(() => {
    try { setReviews(JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, LocalReview>); } catch { /* storage blocked */ }
  }, [key]);
  const set = useCallback((refId: string, r: LocalReview | null) => {
    setReviews((prev) => {
      const next = { ...prev };
      if (r) next[refId] = r; else delete next[refId];
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage blocked */ }
      return next;
    });
  }, [key]);
  return [reviews, set] as const;
}

export default function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const reduce = useReduced();
  const isDesktop = useMedia("(min-width: 1200px)");

  const [job, setJob] = useState<Job | null>(null);
  const [live, setLive] = useState<LiveState>(EMPTY_LIVE);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [statusLine, setStatusLine] = useState("Opening the manuscript…");

  const [filter, setFilter] = useState<Verdict | null>(null);
  const [selected, setSelected] = useState<Focus | null>(null);
  const [hover, setHover] = useState<Focus | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [student, setStudent] = useState(false);
  const [sheet, setSheet] = useState<"selection" | "all" | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const [matches, setMatches] = useState(0);
  const [hint, setHint] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [rerunning, setRerunning] = useState(false);
  const [reviews, setReview] = useLocalReviews(id);

  const sheetRef = useRef<HTMLDivElement>(null);
  const ledgerFirst = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  // ── Load, then stream
  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    const refresh = () => getJob(id).then((j) => { if (!cancelled) setJob(j); return j; });

    refresh()
      .then((j) => {
        if (cancelled) return;
        setStudent(j.mode === "student");
        if (j.status === "completed") { setPhase("done"); return; }
        if (j.status === "error") { setPhase("error"); setError(j.error ?? "The check stopped before it finished."); return; }
        setPhase("streaming");
        // Sample reports replay from the site's own copy of the saved run; everything else streams from the API.
        stop = (sampleNumber(id) !== null ? replaySample.bind(null, id) : subscribeToJob.bind(null, jobEventsUrl(id)))(
          (e) => {
            const d = e.data;
            switch (e.type) {
              case "ingest.done":
                setStatusLine(`Read ${Number(d.words ?? 0).toLocaleString()} words · finding the reference list…`);
                break;
              case "refs.parsed": {
                const refs = (d.refs as { ref_id: string; raw: string }[] | undefined) ?? [];
                setLive((l) => ({ ...l, refs }));
                setStatusLine(`Found ${refs.length} references · linking claims…`);
                break;
              }
              case "claims.linked":
                setLive((l) => ({ ...l, claims: (d.claims as ClaimSpan[] | undefined) ?? [] }));
                void refresh();
                break;
              case "citation.resolved": {
                const refId = String(d.ref_id);
                const match = d.match as { source?: keyof typeof SOURCE_NAME } | null;
                const source = match?.source ? SOURCE_NAME[match.source] : null;
                setLive((l) => ({ ...l, resolved: { ...l.resolved, [refId]: { verdict: d.source_verdict as SourceVerdict, source } } }));
                setStatusLine(`Resolving ${refId} · ${source ? `${source} ✓` : "no index match"} · checking support…`);
                break;
              }
              case "citation.done": {
                const refId = String(d.ref_id);
                setLive((l) => ({
                  ...l,
                  done: l.done.includes(refId) ? l.done : [...l.done, refId],
                  support: { ...l.support, [refId]: (d.support as SupportResult[] | undefined) ?? [] },
                  resolved: d.source_verdict ? { ...l.resolved, [refId]: { verdict: d.source_verdict as SourceVerdict, source: l.resolved[refId]?.source ?? null } } : l.resolved,
                }));
                break;
              }
              case "job.completed":
                void refresh().then(() => { if (!cancelled) setPhase("done"); });
                break;
              case "job.error":
                setError(String(d.message ?? "The check stopped before it finished."));
                setPhase("error");
                break;
            }
          },
          () => {
            void refresh().then((j) => {
              if (cancelled) return;
              if (j.status === "completed") setPhase("done");
              else { setError("Lost the connection to Verity. Reload the page to pick up where it left off."); setPhase("error"); }
            });
          },
        );
      })
      .catch(() => { if (!cancelled) setPhase("missing"); });

    return () => { cancelled = true; stop?.(); };
  }, [id]);

  // ── Derived view model
  const completed = phase === "done" && job?.status === "completed";
  const results = useMemo(() => (completed && job ? bySeverity(job.results) : []), [completed, job]);
  const claimList = useMemo(() => buildClaims(results, live), [results, live]);
  const claims = useMemo(() => new Map(claimList.map((c) => [c.id, c])), [claimList]);
  const manuscript = useMemo(() => (job?.text ? buildManuscript(job.text, claimList) : null), [job?.text, claimList]);
  const claimsByRef = useMemo(() => {
    const m = new Map<string, ClaimView[]>();
    for (const c of claimList) for (const l of c.links) m.set(l.refId, [...(m.get(l.refId) ?? []), c]);
    return m;
  }, [claimList]);

  const liveVerdict = (refId: string): SourceVerdict | null => (live.done.includes(refId) ? live.resolved[refId]?.verdict ?? null : null);
  const bib = completed
    ? byRefNumber(results.map((r) => ({ ref_id: r.ref.ref_id, raw: r.ref.raw, verdict: r.source_verdict as Verdict })))
    : byRefNumber(live.refs.map((r) => ({ ...r, verdict: liveVerdict(r.ref_id) as Verdict | null })));
  const counts = ledgerCounts(completed ? job!.summary : null, live);
  const spectrum = completed ? results.map(slipVerdict) : live.refs.map((r) => liveVerdict(r.ref_id));
  const progress = phase === "streaming" ? (live.refs.length ? live.done.length / live.refs.length : 0.02) : null;

  // ── Focus: what is lit, and which threads to draw
  const active = hover ?? selected;
  const litClaims = useMemo(() => {
    if (!active) return null;
    if (active.kind === "claim") return new Set([active.id]);
    return new Set((claimsByRef.get(active.id) ?? []).map((c) => c.id));
  }, [active, claimsByRef]);
  const litRefs = useMemo(() => {
    if (!active) return null;
    if (active.kind === "ref") return new Set([active.id]);
    return new Set(claims.get(active.id)?.links.map((l) => l.refId) ?? []);
  }, [active, claims]);
  const pairs: ThreadPair[] = useMemo(() => {
    if (!active || !isDesktop || !completed) return [];
    const resultById = new Map(results.map((r) => [r.ref.ref_id, r]));
    const color = (refId: string) => { const r = resultById.get(refId); return r ? pigment(slipVerdict(r)) : "rgb(var(--ink))"; };
    if (active.kind === "claim") return (claims.get(active.id)?.links ?? []).map((l) => ({ claimId: active.id, refId: l.refId, color: color(l.refId) }));
    return (claimsByRef.get(active.id) ?? []).slice(0, 4).map((c) => ({ claimId: c.id, refId: active.id, color: color(active.id) }));
  }, [active, isDesktop, completed, results, claims, claimsByRef]);

  const geometryKey = `${manuscript?.paragraphs.length ?? 0}-${claimList.map((c) => c.id).join(",")}`;
  const geometry = useClaimGeometry(sheetRef, geometryKey);

  const scrollTo = useCallback((el: Element | null, block: ScrollLogicalPosition = "nearest") => {
    el?.scrollIntoView({ block, behavior: reduce ? "auto" : "smooth" });
  }, [reduce]);

  const expand = (refIds: string[]) => setExpanded((s) => new Set([...s, ...refIds]));

  const selectClaim = useCallback((cid: string) => {
    const refs = claims.get(cid)?.links.map((l) => l.refId) ?? [];
    setSelected({ kind: "claim", id: cid });
    setExpanded((s) => new Set([...s, ...refs.slice(0, 1)]));
    if (isDesktop) requestAnimationFrame(() => scrollTo(document.querySelector(`[data-slip="${CSS.escape(refs[0] ?? "")}"]`)));
    else setSheet("selection");
  }, [claims, isDesktop, scrollTo]);

  const selectRef = useCallback((refId: string, opts: { scrollClaim?: boolean } = {}) => {
    setSelected({ kind: "ref", id: refId });
    expand([refId]);
    if (isDesktop) {
      requestAnimationFrame(() => {
        scrollTo(document.querySelector(`[data-slip="${CSS.escape(refId)}"]`));
        const first = claimsByRef.get(refId)?.[0];
        if (opts.scrollClaim && first) scrollTo(document.getElementById(`claim-${first.id}`), "center");
      });
    } else setSheet("selection");
  }, [isDesktop, scrollTo, claimsByRef]);

  const onClaim = (cid: string, e: ClaimEvent) => {
    if (e === "hover") setHover({ kind: "claim", id: cid });
    else if (e === "leave") setHover(null);
    else selectClaim(cid);
  };

  const clearSelection = () => { setSelected(null); setHover(null); setSheet(null); };

  // ── Search the essay with the CSS Custom Highlight API
  useEffect(() => {
    const registry = typeof CSS !== "undefined" && "highlights" in CSS ? CSS.highlights : null;
    if (!registry) return;
    registry.delete("verity-search");
    const q = search?.trim().toLowerCase();
    if (!q || q.length < 2 || !sheetRef.current) { setMatches(0); return; }
    const ranges: Range[] = [];
    const walker = document.createTreeWalker(sheetRef.current.querySelector(".prose-ms") ?? sheetRef.current, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent?.toLowerCase() ?? "";
      for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + q.length)) {
        const r = document.createRange();
        r.setStart(n, i); r.setEnd(n, i + q.length);
        ranges.push(r);
      }
    }
    setMatches(ranges.length);
    if (ranges.length) {
      registry.set("verity-search", new Highlight(...ranges));
      ranges[0].startContainer.parentElement?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }
    return () => { registry.delete("verity-search"); };
  }, [search, reduce]);

  // ── Keyboard reviewer mode
  const order = results.map((r) => r.ref.ref_id);
  const currentRef = selected?.kind === "ref" ? selected.id : selected ? claims.get(selected.id)?.links[0]?.refId ?? null : null;
  const step = (dir: 1 | -1) => {
    if (!order.length) return;
    const i = currentRef ? order.indexOf(currentRef) : -1;
    selectRef(order[(i + dir + order.length) % order.length], { scrollClaim: true });
  };
  const review = (decision: LocalReview["decision"]) => {
    if (currentRef) setReview(currentRef, { decision, note: null, reviewed_at: new Date().toISOString() });
  };
  const dismissHint = () => { setHint(false); try { localStorage.setItem("verity.hint.keys", "1"); } catch { /* blocked */ } };

  useHotkeys({
    j: () => step(1),
    k: () => step(-1),
    Enter: () => { if (currentRef) setExpanded((s) => { const n = new Set(s); if (n.has(currentRef)) n.delete(currentRef); else n.add(currentRef); return n; }); },
    a: () => review("agree"),
    o: () => review("override"),
    f: () => ledgerFirst.current?.focus(),
    "/": () => { setSearch((s) => s ?? ""); requestAnimationFrame(() => searchInput.current?.focus()); },
    "?": () => { setKeysOpen(true); dismissHint(); },
    Escape: () => { clearSelection(); setSearch(null); },
    "mod+k": () => setPaletteOpen((o) => !o),
  });

  useEffect(() => {
    if (!completed || !results.length) return;
    let seen = "1";
    try { seen = localStorage.getItem("verity.hint.keys") ?? ""; } catch { /* blocked */ }
    if (seen) return;
    const t = setTimeout(() => setHint(true), 4000);
    return () => clearTimeout(t);
  }, [completed, results.length]);

  const rerunLive = async () => {
    if (!job?.sample) return;
    setRerunning(true);
    try { router.push(`/check/${await submitSample(job.sample, student ? "student" : "teacher", true)}`); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn’t start a live check."); setRerunning(false); }
  };

  const onDelete = async () => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    try { await deleteJob(id); router.push("/"); } catch (e) { setError(e instanceof Error ? e.message : "Couldn’t delete this report."); }
  };

  const paletteItems: PaletteItem[] = [
    ...results.map((r) => ({ id: `go-${r.ref.ref_id}`, group: "Jump to a finding", label: r.ref.title ?? r.ref.raw.slice(0, 80), hint: r.ref.ref_id, verdict: slipVerdict(r), run: () => selectRef(r.ref.ref_id, { scrollClaim: true }) })),
    ...LEDGER.filter((l) => (counts[l.key] ?? 0) > 0).map((l) => ({ id: `f-${l.key}`, group: "Filter", label: `Show ${l.label}`, hint: String(counts[l.key]), verdict: l.verdict, run: () => setFilter(l.verdict) })),
    { id: "student", group: "View", label: student ? "Switch to teacher view" : "Switch to student view (adds how-to-fix notes)", run: () => setStudent((s) => !s) },
    { id: "keys", group: "View", label: "Keyboard shortcuts", hint: "?", run: () => setKeysOpen(true) },
    { id: "print", group: "Report", label: "Download report (print or save as PDF)", run: () => window.print() },
    { id: "eval", group: "Report", label: "Open the evaluation", run: () => router.push("/eval") },
    { id: "new", group: "Report", label: "Start a new check", run: () => router.push("/#submit") },
  ];

  // ── Sheet content for tablet and phone
  const sheetResults = sheet === "all" ? results
    : selected?.kind === "claim" ? results.filter((r) => claims.get(selected.id)?.links.some((l) => l.refId === r.ref.ref_id))
    : selected?.kind === "ref" ? results.filter((r) => r.ref.ref_id === selected.id) : [];
  const issueCount = results.filter((r) => VERDICTS[slipVerdict(r)].severity < 7).length;
  const created = job ? new Date(job.created_at) : null;
  const dossierProps = {
    claims, litRefs, filter, student, reviews,
    jobId: id,
    repairs: job?.repairs ?? {},
    degraded: job?.degraded_sources ?? [],
    onToggle: (refId: string) => {
      setSelected({ kind: "ref", id: refId });
      setExpanded((s) => { const n = new Set(s); if (n.has(refId)) n.delete(refId); else n.add(refId); return n; });
    },
    onHover: (refId: string, on: boolean) => setHover(on ? { kind: "ref", id: refId } : null),
    onReview: setReview,
  };

  // ── States without a report
  if (phase === "missing" || (phase === "error" && !job?.text)) {
    return (
      <>
        <Masthead />
        <main id="main" className="wrap py-24">
          <div className="max-w-xl">
            <VerdictMark verdict={phase === "missing" ? "NOT_FOUND" : "NEEDS_REVIEW"} size={32} />
            <h1 className="mt-4 font-display text-2xl">{phase === "missing" ? "This report isn’t on file." : "The check stopped early."}</h1>
            <p className="mt-3 font-serif text-md text-graphite">
              {phase === "missing" ? "Reports are deleted 24 hours after a check, or sooner if you delete them. The link may also be mistyped." : error}
            </p>
            <Link href="/#submit" className="btn-primary mt-8"><span className="btn-label">Start a new check</span></Link>
          </div>
        </main>
      </>
    );
  }

  const noRefs = completed && results.length === 0;

  return (
    <>
      <Masthead dateline={false}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/#submit" className="btn-text text-sm">New check</Link>
          <div role="tablist" aria-label="View" className="flex gap-3 border-b border-rule">
            {(["teacher", "student"] as const).map((m) => {
              const on = (m === "student") === student;
              return (
                <button key={m} role="tab" aria-selected={on} onClick={() => setStudent(m === "student")} className={`smallcaps relative pb-1.5 ${on ? "text-ink" : "text-graphite hover:text-ink"}`}>
                  {m} view
                  {on && <motion.span layoutId="mode-underline" className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" transition={{ duration: 0.24, ease: EASE_ENTER }} />}
                </button>
              );
            })}
          </div>
          <button type="button" className="btn-ghost" onClick={() => window.print()} disabled={!completed}>Download report</button>
          <button type="button" className="btn-ghost" onClick={onDelete} onBlur={() => setConfirmDelete(false)} style={confirmDelete ? { color: pigment("NOT_FOUND") } : undefined}>
            {confirmDelete ? "Confirm: delete now" : "Delete my data"}
          </button>
          <button type="button" className="btn-ghost hidden xl:inline-flex" onClick={() => setPaletteOpen(true)}>
            <kbd className="mono text-2xs">Ctrl K</kbd>
          </button>
        </div>
      </Masthead>

      {/* Ledger: the summary of findings, one typographic line */}
      <div data-report-head className="z-20 bg-paper xl:sticky xl:top-0 xl:border-b xl:border-rule/60">
        <div className="wrap pb-3 pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <p className="section-label w-full">
              Referee report{created ? ` · ${created.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}` : ""}
            </p>
            <LedgerLine counts={counts} filter={filter} onFilter={setFilter} firstRef={ledgerFirst} />
            <p className="mono text-xs text-graphite" aria-hidden="true">
              {phase === "streaming" ? statusLine : phase === "loading" ? "Opening…" : phase === "error" ? `Stopped · checked ${live.done.length} of ${live.refs.length}` : `Checked ${counts.total ?? 0} of ${counts.total ?? 0}`}
            </p>
          </div>
          <div className="mt-3"><VerdictSpectrum verdicts={spectrum} total={counts.total ?? 0} /></div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {phase === "streaming" ? `Checked ${live.done.length} of ${live.refs.length} citations.` : completed ? `Check complete. ${issueCount} findings need attention.` : ""}
      </p>

      {job?.degraded_sources?.length ? (
        <div className="wrap no-print">
          <p className="mt-2 border-l-2 pl-3 font-serif text-base text-graphite" style={{ borderColor: pigment("NEEDS_REVIEW") }}>
            {job.degraded_sources.join(", ")} {job.degraded_sources.length === 1 ? "was" : "were"} unavailable for part of this check. References that couldn’t be checked are marked, not reported as missing.
          </p>
        </div>
      ) : null}

      {completed && (job?.unlisted?.length || job?.uncited?.length) ? (
        <div className="wrap">
          <div className="mt-2 space-y-1 border-l-2 pl-3 font-serif text-base" style={{ borderColor: pigment("METADATA_MISMATCH") }}>
            {job.unlisted?.length ? (
              <p><span className="font-semibold">Cited but not listed:</span> {job.unlisted.join(", ")}. These appear in the text but match nothing in the reference list.</p>
            ) : null}
            {job.uncited?.length ? (
              <p><span className="font-semibold">Listed but never cited:</span>{" "}
                {job.uncited.map((id) => { const raw = job.results.find((r) => r.ref.ref_id === id)?.ref.raw ?? ""; return `${id} (${raw.slice(0, 60)}${raw.length > 60 ? "…" : ""})`; }).join("; ")}.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="wrap">
          <p role="alert" className="mt-2 border-l-2 pl-3 font-serif text-base" style={{ borderColor: pigment("NOT_FOUND"), color: pigment("NOT_FOUND") }}>
            {error}
          </p>
        </div>
      ) : null}

      <main id="main" className="wrap pb-28 pt-6 xl:pb-16">
        {search !== null && (
          <div className="no-print mb-4 flex max-w-xl items-end gap-3">
            <label className="flex-1">
              <span className="smallcaps text-graphite">Search the essay</span>
              <input ref={searchInput} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setSearch(null); }} className="field" placeholder="A word or phrase" />
            </label>
            <span className="mono pb-2.5 text-xs text-graphite" aria-live="polite">{search.trim().length > 1 ? `${matches} found` : ""}</span>
            <button type="button" className="btn-ghost mb-1" onClick={() => setSearch(null)}>Close</button>
          </div>
        )}

        {noRefs ? (
          <div className="max-w-xl py-16">
            <VerdictMark verdict="NEEDS_REVIEW" size={32} />
            <h1 className="mt-4 font-display text-2xl">No reference list found.</h1>
            <p className="mt-3 font-serif text-md text-graphite">
              Verity looks for a heading like <em>References</em>, <em>Works Cited</em> or <em>Bibliography</em> near the end of the essay, then checks each entry under it.
            </p>
            <Link href="/#submit" className="btn-primary mt-8"><span className="btn-label">Try another file</span></Link>
          </div>
        ) : (
          <div className="xl:grid xl:grid-cols-[44px_minmax(0,1fr)_56px_380px] 2xl:grid-cols-[44px_minmax(0,1fr)_72px_420px] print:!block">
            <div className="no-print"><Minimap geometry={geometry} claims={claims} filter={filter} onJump={(cid) => { scrollTo(document.getElementById(`claim-${cid}`), "center"); selectClaim(cid); }} /></div>

            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.995 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: reduce ? 0.15 : 0.45, ease: EASE_ENTER }}
              className="min-w-0"
            >
              <EssayView
                sheetRef={sheetRef}
                geometry={geometry}
                manuscript={manuscript}
                claims={claims}
                lit={litClaims}
                filter={filter}
                progress={progress}
                onClaim={onClaim}
                header={
                  <header className="border-b border-rule px-5 pb-6 pt-8 md:pl-[76px] md:pr-12">
                    <p className="smallcaps text-graphite">{student ? "Your essay" : "Submitted manuscript"}</p>
                    <h1 className="mt-2 max-w-[22ch] text-balance font-display text-2xl md:text-3xl">{manuscript?.title ?? "Untitled manuscript"}</h1>
                    <p className="mt-3 font-serif text-base italic text-graphite">
                      {[job?.words ? `${job.words.toLocaleString()} words` : null, counts.total ? `${counts.total} references` : null, job?.recorded_at ? `saved check from ${new Date(job.recorded_at).toLocaleDateString(undefined, { dateStyle: "medium" })}` : created ? `checked ${created.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : null, job?.expires_at ? `deleted ${new Date(job.expires_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : null].filter(Boolean).join(" · ")}
                    </p>
                    {job?.recorded_at && (
                      <p className="no-print mt-4 max-w-measure border-l-2 border-rule-strong pl-3 text-sm text-graphite">
                        A saved run of a built-in sample{job.recorded_nli ? ", made with the full pipeline (local NLI model plus Gemini)," : ""} replayed so it opens instantly.{" "}
                        {job.sample ? (
                          <button type="button" className="btn-text" onClick={rerunLive} disabled={rerunning}>
                            {rerunning ? "Starting a live check…" : "Re-run it live"}
                          </button>
                        ) : null}{" "}
                        or paste your own essay. Live checks on the free server use Gemini without the NLI model and can take a minute.
                      </p>
                    )}
                    {completed && !job?.text && (
                      <p className="mt-4 text-sm text-graphite">This report was made before Verity kept the essay text, so only the reference list is shown.</p>
                    )}
                    {completed && job?.text && claimList.length === 0 && (
                      <p className="mt-4 max-w-measure border-l-2 border-rule-strong pl-3 text-sm text-graphite">
                        No in-text citations were linked to the reference list, so the references below were checked on their own.
                      </p>
                    )}
                  </header>
                }
                footer={
                  <Bibliography
                    entries={bib}
                    activeRef={active?.kind === "ref" ? active.id : null}
                    filterMatch={(refId) => { const r = results.find((x) => x.ref.ref_id === refId); return !r || matchesSlip(r, filter); }}
                    onRef={(refId, e) => {
                      if (e === "hover") setHover({ kind: "ref", id: refId });
                      else if (e === "leave") setHover(null);
                      else if (completed) selectRef(refId);
                    }}
                  />
                }
              />
              {completed && <PrintNotes degraded={job?.degraded_sources ?? []} results={results} claims={claims} reviews={reviews} />}
            </motion.div>

            <div aria-hidden="true" />

            {/* Evidence dossier (desktop) */}
            {isDesktop && (
              <motion.aside
                aria-label="Evidence dossier"
                initial={{ opacity: 0, x: reduce ? 0 : 8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.28, delay: reduce ? 0 : 0.18, ease: EASE_ENTER }}
                data-dossier
                className="no-print sticky top-[124px] max-h-[calc(100vh-136px)] overflow-y-auto overscroll-contain pb-10 pr-1"
              >
                <p className="section-label mb-3">Evidence dossier · most serious first</p>
                {completed ? (
                  <Dossier results={results} expanded={expanded} {...dossierProps} />
                ) : (
                  <ol className="space-y-3">
                    {byRefNumber(live.refs).map((r) => (
                      <li key={r.ref_id}>
                        <PendingSlip refId={r.ref_id} raw={r.raw} verdict={live.resolved[r.ref_id]?.verdict ?? null} source={live.resolved[r.ref_id]?.source ?? null} done={live.done.includes(r.ref_id)} stopped={phase === "error"} />
                      </li>
                    ))}
                    {!live.refs.length && <li className="skeleton-lines h-40" aria-hidden="true" />}
                  </ol>
                )}
              </motion.aside>
            )}
          </div>
        )}
      </main>

      {isDesktop && <EvidenceThread pairs={pairs} />}

      {/* Tablet and phone: findings in a sheet */}
      {!isDesktop && (
        <>
          <DossierSheet open={sheet !== null && completed} title={sheet === "all" ? "All findings" : "Finding"} onClose={() => setSheet(null)}>
            {sheet === "selection" && selected?.kind === "claim" && claims.get(selected.id) && (
              <blockquote className="mb-4 border-l border-ink pl-3 font-serif text-base leading-snug">“{claims.get(selected.id)!.text}”</blockquote>
            )}
            <Dossier results={sheetResults} expanded={sheet === "all" ? expanded : new Set(sheetResults.map((r) => r.ref.ref_id))} {...dossierProps} />
          </DossierSheet>
          {completed && sheet === null && (
            <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper/95 px-4 py-2.5 backdrop-saturate-150">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm"><span className="mono">{counts.total}</span> citations · <span className="mono" style={{ color: issueCount ? pigment("NOT_FOUND") : undefined }}>{issueCount}</span> need attention</p>
                <button type="button" className="btn-primary h-9 px-4 text-sm" onClick={() => setSheet("all")}><span className="btn-label">View findings</span></button>
              </div>
            </div>
          )}
        </>
      )}

      {hint && (
        <div className="settle no-print fixed bottom-5 left-5 z-30 hidden items-center gap-3 rounded border border-rule bg-paper-raised px-3 py-2 text-sm shadow-lift xl:flex" role="status">
          <span>Press <kbd className="mono rounded border border-rule-strong px-1 text-xs">?</kbd> for reviewer shortcuts</span>
          <button type="button" className="btn-ghost h-6" onClick={dismissHint} aria-label="Dismiss">Dismiss</button>
        </div>
      )}

      <ShortcutSheet open={keysOpen} onClose={() => setKeysOpen(false)} />
      {paletteOpen && <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} items={paletteItems} />}
    </>
  );
}

/** Print only: every finding written out after the manuscript, like a referee’s notes. */
function PrintNotes({ results, claims, reviews, degraded }: { degraded: string[]; results: ReturnType<typeof bySeverity>; claims: Map<string, ClaimView>; reviews: Record<string, LocalReview> }) {
  return (
    <section className="print-only print-break mt-10">
      <h2 className="font-display text-xl">Referee notes</h2>
      <ol className="mt-4 space-y-5">
        {results.map((r) => {
          const v = slipVerdict(r);
          return (
            <li key={r.ref.ref_id} className="print-avoid border-t border-ink pt-2 font-serif text-[10.5pt]">
              <p><strong className="font-sans text-[9pt] uppercase tracking-wider">{r.ref.ref_id} · {VERDICTS[v].label}</strong> — {describeVerdict(v, degraded)}</p>
              <p className="mt-1">{r.ref.raw}</p>
              {r.note && <p className="mt-1">{r.note}</p>}
              {r.retraction && <p className="mt-1">Notice: {String(r.retraction.type ?? "retraction").replace(/-/g, " ")}{r.retraction.url ? ` (${String(r.retraction.url)})` : ""}</p>}
              {reviews[r.ref.ref_id] && (
                <p className="mt-1"><em>Reviewer: {reviews[r.ref.ref_id].decision === "agree" ? "agreed" : "overrode the verdict"}</em>{reviews[r.ref.ref_id].note ? ` — ${reviews[r.ref.ref_id].note}` : ""}</p>
              )}
              {r.match && Object.entries(r.match.field_diffs).map(([f, [w, found]]) => (
                <p key={f} className="mt-1">{fieldLabel(f)}: <del>{w ?? "(missing)"}</del> → {found ?? "—"}</p>
              ))}
              {r.support.map((s) => (
                <div key={s.claim_id} className="mt-1.5">
                  <p><em>Claim ({VERDICTS[s.verdict].label.toLowerCase()}):</em> “{claims.get(s.claim_id)?.text}”</p>
                  {s.evidence?.quote && <p className="mt-0.5 pl-4">Source: “{s.evidence.quote}” <span className="font-mono text-[8pt]">{s.evidence.location}</span></p>}
                  {s.explanation && <p className="mt-0.5 pl-4">{s.explanation}</p>}
                </div>
              ))}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

