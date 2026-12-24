"use client";
import { useState } from "react";
import { MarkCaret } from "@/components/marks/Marks";
import type { CitationResult } from "@/lib/types";
import { correctedReference, fieldDiffers, fieldLabel } from "@/lib/report";
import { pigment } from "@/lib/verdicts";

const FIELDS = ["title", "authors", "year", "venue"] as const;

/** Editor’s correction: the wrong value struck through, the right one written in above it. */
export function CorrectionSlip({ result }: { result: CitationResult }) {
  const [copied, setCopied] = useState(false);
  const m = result.match;
  if (!m) return null;
  const diffs = Object.entries(m.field_diffs);
  if (!diffs.length) return null;
  const matching = FIELDS.filter((f) => !fieldDiffers(m.field_diffs, f) && (f === "authors" ? m.authors.length > 0 : m[f] != null)).length;
  const corrected = correctedReference(result);

  return (
    <section aria-label="Reference details, as written and as found">
      <h4 className="section-label mb-1">As written · as found</h4>
      <dl>
        {diffs.map(([field, [written, found]]) => (
          <div key={field} className="grid grid-cols-[5.5rem_1fr] gap-x-3 border-b border-rule py-2.5 last:border-0">
            <dt className="smallcaps pt-[1.55rem] leading-tight text-graphite">{fieldLabel(field)}</dt>
            <dd className="relative pl-4 font-serif text-base leading-snug">
              <ins className="block no-underline text-ink">{found ?? "—"}</ins>
              <span className="absolute left-0 top-[1.05rem]" aria-hidden="true">
                <MarkCaret size={13} color={pigment("METADATA_MISMATCH")} />
              </span>
              <del
                className="mt-1 block text-graphite"
                style={{ textDecorationColor: pigment("METADATA_MISMATCH"), textDecorationThickness: "1.5px" }}
              >
                {written ?? "(missing)"}
              </del>
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-graphite">
          {matching > 0 ? `${matching} other field${matching === 1 ? "" : "s"} match.` : "Other fields could not be compared."}
        </p>
        {corrected && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              void navigator.clipboard?.writeText(corrected).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? "Copied" : "Copy corrected reference"}
          </button>
        )}
        <span className="sr-only" aria-live="polite">{copied ? "Corrected reference copied" : ""}</span>
      </div>
    </section>
  );
}
