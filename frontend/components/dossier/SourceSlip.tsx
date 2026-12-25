"use client";
import { VerdictMark } from "@/components/marks/Marks";
import { StampRetracted } from "@/components/marks/StampRetracted";
import type { ClaimView } from "@/lib/report";
import { slipVerdict } from "@/lib/report";
import type { CitationResult, Confidence, LocalReview, Repair } from "@/lib/types";
import { BASIS_LABEL, CONFIDENCE_TALLY, SOURCE_NAME, VERDICTS, describeVerdict, pigment } from "@/lib/verdicts";
import { CorrectionSlip } from "./CorrectionSlip";
import { EvidenceClipping } from "./EvidenceClipping";
import { RepairPanel } from "./RepairPanel";
import { ReviewControls } from "./ReviewControls";
import { SignalsPanel } from "./SignalsPanel";

/** Confidence in a claim-support verdict. Existence, details and retractions are lookups, so they carry no tally. */
function Tally({ confidence }: { confidence: Confidence }) {
  const n = CONFIDENCE_TALLY[confidence];
  return (
    <span className="inline-flex items-center gap-[3px]" role="img" aria-label={`${confidence} confidence`} title={`Claim support: ${confidence} confidence`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={`h-[7px] w-[7px] rounded-full border border-ink ${i < n ? "bg-ink" : ""}`} />
      ))}
    </span>
  );
}

const str = (v: unknown) => (typeof v === "number" ? String(v) : typeof v === "string" && v ? v : null);
const noticeLabel = (t: string | null) => (t === "partial-retraction" ? "Partial retraction" : "Expression of concern");

export interface SourceSlipProps {
  result: CitationResult;
  jobId: string;
  repair: Repair | null;
  claims: Map<string, ClaimView>;
  expanded: boolean;
  lit: boolean;
  dimmed: boolean;
  student: boolean;
  degraded: string[];
  review: LocalReview | null;
  onToggle: () => void;
  onHover: (on: boolean) => void;
  onReview: (r: LocalReview | null) => void;
}

/** One reference as an index card: verdict rule on top, the reference as written, then the evidence. */
export function SourceSlip({ result, jobId, repair, claims, expanded, lit, dimmed, student, degraded, review, onToggle, onHover, onReview }: SourceSlipProps) {
  const id = result.ref.ref_id;
  const v = slipVerdict(result);
  const style = VERDICTS[v];
  const sourceStyle = VERDICTS[result.source_verdict];
  const headline = result.support.find((s) => s.verdict === v && s.verdict !== "NO_ACCESS");
  const retraction = result.retraction;
  const searchUrl = `https://search.crossref.org/search/works?q=${encodeURIComponent(result.ref.title ?? result.ref.raw.slice(0, 160))}&from_ui=yes`;

  return (
    <article
      id={`slip-${id}`}
      data-slip={id}
      aria-labelledby={`slip-${id}-h`}
      className="print-avoid relative rounded border border-rule bg-paper-raised transition-[opacity,box-shadow] duration-200 ease-enter"
      style={{
        borderTop: `2px solid ${pigment(v)}`,
        opacity: dimmed ? 0.55 : 1,
        boxShadow: lit ? `0 0 0 1px ${pigment(v, 0.5)}, 0 8px 24px -14px rgb(28 27 24 / 0.3)` : undefined,
      }}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
      <button type="button" aria-expanded={expanded} aria-controls={`slip-${id}-body`} onClick={onToggle} className="block w-full rounded px-4 pb-3.5 pt-3 text-left">
        <span className="flex items-center gap-2">
          <VerdictMark verdict={v} size={18} />
          <span id={`slip-${id}-h`} className="smallcaps" style={{ color: pigment(v) }}>{style.label}</span>
          {v !== result.source_verdict && (
            <span className="smallcaps text-graphite">· source {sourceStyle.label.toLowerCase()}</span>
          )}
          <span className="ml-auto flex items-center gap-2.5">
            {headline && <Tally confidence={headline.confidence} />}
            <span className="mono text-xs text-graphite">{id}</span>
          </span>
        </span>
        <span className={`mt-2 block font-serif text-sm leading-snug text-ink ${expanded ? "" : "line-clamp-2"}`}>{result.ref.raw}</span>
        {!expanded && <span className="mt-1.5 block text-sm text-graphite">{describeVerdict(v, degraded)}</span>}
      </button>

      {expanded && (
        <div id={`slip-${id}-body`} className="settle space-y-5 border-t border-rule px-4 pb-4 pt-4">
          {retraction && result.source_verdict !== "RETRACTED" && (
            <p className="rounded-sm border border-rule px-3 py-2 text-sm">
              <span className="font-semibold">{noticeLabel(str(retraction.type))}</span>{str(retraction.date) ? ` (${str(retraction.date)})` : ""}: the publisher has flagged this paper, but it has not been fully retracted. Read the notice before relying on it.
              {str(retraction.url) && (
                <> <a className="font-semibold underline" href={str(retraction.url)!} target="_blank" rel="noopener noreferrer">Read the notice<span className="sr-only"> (opens in a new tab)</span></a></>
              )}
            </p>
          )}
          {retraction && result.source_verdict === "RETRACTED" && (
            <div className="-mx-4 -mt-4 flex flex-wrap items-center gap-4 px-4 py-3 text-paper-raised" style={{ background: pigment("RETRACTED") }}>
              <span className="rounded-sm bg-paper-raised px-1 py-0.5"><StampRetracted width={110} date={str(retraction.date)} animate /></span>
              <p className="flex-1 text-sm">
                {(str(retraction.type) ?? "retraction").replace(/^./, (c) => c.toUpperCase()).replace(/-/g, " ")} notice{str(retraction.date) ? ` from ${str(retraction.date)}` : ""}.
                {str(retraction.url) && (
                  <> <a className="font-semibold underline" href={str(retraction.url)!} target="_blank" rel="noopener noreferrer">Read the notice<span className="sr-only"> (opens in a new tab)</span></a></>
                )}
              </p>
            </div>
          )}

          {result.note && <p className="border-l-2 border-rule pl-3 font-serif text-base">{result.note}</p>}
          <p className="text-sm text-graphite">
            {describeVerdict(result.source_verdict, degraded)}
            {result.match && (
              <> Matched in {SOURCE_NAME[result.match.source]}: <a className="text-ink underline" href={result.match.url} target="_blank" rel="noopener noreferrer"><cite className="not-italic">{result.match.title}</cite>{result.match.year ? ` (${result.match.year})` : ""}<span className="sr-only"> (opens in a new tab)</span></a>.</>
            )}
          </p>

          <CorrectionSlip result={result} />

          {result.support.map((s) => {
            const claim = claims.get(s.claim_id);
            const sv = VERDICTS[s.verdict];
            return (
              <section key={s.claim_id} aria-label={`Claim support: ${sv.label}`} className="space-y-3">
                <div className="flex items-center gap-2">
                  <VerdictMark verdict={s.verdict} size={16} />
                  <span className="smallcaps" style={{ color: pigment(s.verdict) }}>{sv.label}</span>
                  {s.verdict !== "NO_ACCESS" && <Tally confidence={s.confidence} />}
                  {s.evidence && <span className="mono ml-auto text-2xs uppercase tracking-wide text-graphite">{BASIS_LABEL[s.evidence.basis]}</span>}
                </div>
                {claim && (
                  <blockquote className="border-l border-ink pl-3 font-serif text-base leading-snug text-ink">
                    <span className="smallcaps mb-1 block text-graphite">The essay says</span>
                    “{claim.text}”
                  </blockquote>
                )}
                {s.evidence?.quote ? (
                  <>
                    <p className="smallcaps text-graphite">The source says</p>
                    <EvidenceClipping evidence={s.evidence} sourceUrl={result.match?.url ?? null} sweepKey={`${id}-${s.claim_id}`} />
                  </>
                ) : null}
                {s.explanation && <p className="text-sm leading-relaxed text-graphite">{s.explanation}</p>}
              </section>
            );
          })}

          <RepairPanel jobId={jobId} result={result} saved={repair} />

          {student && style.fix && (
            <div className="border-l-2 pl-3" style={{ borderColor: pigment(v) }}>
              <p className="smallcaps text-graphite">How to fix</p>
              <p className="mt-1 font-serif text-base leading-snug text-ink">{style.fix}</p>
              {(v === "NOT_FOUND" || v === "UNSUPPORTED" || v === "CONTRADICTED") && (
                <p className="mt-2 text-sm">
                  <a className="font-semibold text-ink underline" href={searchUrl} target="_blank" rel="noopener noreferrer">
                    Find a real source in Crossref<span aria-hidden="true"> ↗</span><span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  <span className="text-graphite"> · Read it before you cite it.</span>
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-graphite">
            {result.ref.doi && (
              <a className="mono underline" href={`https://doi.org/${result.ref.doi}`} target="_blank" rel="noopener noreferrer">doi:{result.ref.doi}</a>
            )}
            {result.ref.year && <span className="mono">{result.ref.year}</span>}
            {result.ref.venue && <span className="font-serif italic">{result.ref.venue}</span>}
          </div>

          <SignalsPanel result={result} degraded={degraded} />
          <ReviewControls result={result} review={review} onReview={onReview} />
        </div>
      )}
    </article>
  );
}

/** A reference still being checked: the raw entry and whatever the stream has said about it so far. */
export function PendingSlip({ refId, raw, verdict, source, done, stopped = false }: { refId: string; raw: string; verdict: CitationResult["source_verdict"] | null; source: string | null; done: boolean; stopped?: boolean }) {
  return (
    <article id={`slip-${refId}`} data-slip={refId} className="settle rounded border border-rule bg-paper-raised px-4 pb-3.5 pt-3" style={{ borderTop: `2px solid ${verdict ? pigment(verdict) : "rgb(var(--rule-strong))"}` }}>
      <p className="flex items-center gap-2">
        <VerdictMark verdict={verdict} size={18} animate />
        <span className="smallcaps" style={{ color: verdict ? pigment(verdict) : "rgb(var(--graphite))" }}>
          {verdict ? VERDICTS[verdict].label : stopped ? "Not checked" : "Checking"}
        </span>
        <span className="mono ml-auto text-xs text-graphite">{refId}</span>
      </p>
      <p className="mt-2 line-clamp-2 font-serif text-sm leading-snug text-ink">{raw}</p>
      <p className="mono mt-1.5 text-xs text-graphite">
        {stopped && !done ? (verdict ? "The check stopped before support was judged." : "The check stopped before this reference was looked up.") : !verdict ? "Resolving…" : source ? `Found in ${source}${done ? "" : " · checking support…"}` : verdict === "COULD_NOT_CHECK" ? "A service was unavailable" : done ? "Done" : "Searched Crossref, OpenAlex, Semantic Scholar"}
      </p>
    </article>
  );
}
