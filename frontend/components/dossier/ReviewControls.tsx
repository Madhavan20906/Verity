"use client";
import { useState } from "react";
import { MarkTick } from "@/components/marks/Marks";
import type { CitationResult, LocalReview } from "@/lib/types";

/** Agree / override with an optional note. Saved in this browser only; the API has no review endpoint yet. */
export function ReviewControls({ result, review, onReview }: {
  result: CitationResult;
  review: LocalReview | null;
  onReview: (r: LocalReview | null) => void;
}) {
  const [note, setNote] = useState("");
  const shown = result.reviewed ?? review;

  if (shown)
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-rule pt-3 text-sm">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
          <MarkTick size={16} color="rgb(var(--ink))" /> Reviewed · {shown.decision === "agree" ? "agreed" : "overridden"}
        </span>
        {shown.note && <span className="font-serif italic text-graphite">“{shown.note}”</span>}
        {!result.reviewed && (
          <>
            <span className="text-xs text-graphite">Saved on this device</span>
            <button type="button" className="btn-ghost ml-auto" onClick={() => onReview(null)}>Undo</button>
          </>
        )}
      </div>
    );

  const decide = (decision: LocalReview["decision"]) =>
    onReview({ decision, note: note.trim() || null, reviewed_at: new Date().toISOString() });

  return (
    <div className="border-t border-rule pt-3">
      <label htmlFor={`note-${result.ref.ref_id}`} className="smallcaps text-graphite">Reviewer’s note (optional)</label>
      <input
        id={`note-${result.ref.ref_id}`}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="field py-1.5 text-base"
        placeholder="e.g. Checked the PDF; the figure is on p. 14"
      />
      <div className="mt-3 flex items-center gap-5">
        <button type="button" className="btn-text" onClick={() => decide("agree")}>Agree<kbd className="mono ml-1 text-2xs text-pencil">A</kbd></button>
        <button type="button" className="btn-text" onClick={() => decide("override")}>Override<kbd className="mono ml-1 text-2xs text-pencil">O</kbd></button>
      </div>
    </div>
  );
}
