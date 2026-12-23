"use client";
import { motion } from "motion/react";
import type { ClaimView } from "@/lib/report";
import { slipVerdicts } from "@/lib/report";
import type { CitationResult, LocalReview, Repair } from "@/lib/types";
import { DURATION, EASE_ENTER } from "@/lib/motion";
import type { Verdict } from "@/lib/verdicts";
import { SourceSlip } from "./SourceSlip";

export interface DossierProps {
  results: CitationResult[];
  jobId: string;
  repairs: Record<string, Repair>;
  claims: Map<string, ClaimView>;
  expanded: Set<string>;
  litRefs: Set<string> | null;
  filter: Verdict | null;
  student: boolean;
  degraded: string[];
  reviews: Record<string, LocalReview>;
  onToggle: (refId: string) => void;
  onHover: (refId: string, on: boolean) => void;
  onReview: (refId: string, r: LocalReview | null) => void;
}

export const matchesSlip = (r: CitationResult, filter: Verdict | null) => !filter || slipVerdicts(r).includes(filter);

/** Source slips, most serious first. A filter floats matching slips to the top and fades the rest. */
export function Dossier({ results, jobId, repairs, claims, expanded, litRefs, filter, student, degraded, reviews, onToggle, onHover, onReview }: DossierProps) {
  const ordered = filter ? [...results].sort((a, b) => Number(matchesSlip(b, filter)) - Number(matchesSlip(a, filter))) : results;
  return (
    <ol className="space-y-3">
      {ordered.map((r) => {
        const id = r.ref.ref_id;
        return (
          <motion.li key={id} layout="position" transition={{ duration: DURATION.standard, ease: EASE_ENTER }}>
            <SourceSlip
              result={r}
              jobId={jobId}
              repair={repairs[id] ?? null}
              claims={claims}
              expanded={expanded.has(id)}
              lit={!!litRefs?.has(id)}
              dimmed={(!!litRefs && !litRefs.has(id)) || !matchesSlip(r, filter)}
              student={student}
              degraded={degraded}
              review={reviews[id] ?? null}
              onToggle={() => onToggle(id)}
              onHover={(on) => onHover(id, on)}
              onReview={(rv) => onReview(id, rv)}
            />
          </motion.li>
        );
      })}
    </ol>
  );
}
