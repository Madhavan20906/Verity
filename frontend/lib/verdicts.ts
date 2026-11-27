import type { SourceVerdict, SupportVerdict } from "./types";

interface VerdictUI {
  label: string;
  tailwind: string;      // text + bg + border tailwind classes
  dot: string;           // bg color class for the dot
  severity: number;
}

export const VERDICT_UI: Record<SourceVerdict | SupportVerdict, VerdictUI> = {
  VERIFIED:          { label: "Verified",           tailwind: "text-verified     bg-verified-dim     border-verified/25",     dot: "bg-verified",     severity: 0 },
  METADATA_MISMATCH: { label: "Partial match",       tailwind: "text-partial      bg-partial-dim      border-partial/25",      dot: "bg-partial",      severity: 2 },
  NOT_FOUND:         { label: "Not found",           tailwind: "text-not-found    bg-not-found-dim    border-not-found/25",    dot: "bg-not-found",    severity: 1 },
  RETRACTED:         { label: "Retracted",           tailwind: "text-retracted    bg-retracted-dim    border-retracted/25",    dot: "bg-retracted",    severity: 0 },
  UNVERIFIABLE_TYPE: { label: "Unverifiable",        tailwind: "text-not-found    bg-not-found-dim    border-not-found/25",    dot: "bg-not-found",    severity: 5 },
  SUPPORTED:         { label: "Supported",           tailwind: "text-verified     bg-verified-dim     border-verified/25",     dot: "bg-verified",     severity: 0 },
  PARTIAL:           { label: "Partially supported", tailwind: "text-partial      bg-partial-dim      border-partial/25",      dot: "bg-partial",      severity: 4 },
  UNSUPPORTED:       { label: "Unsupported",         tailwind: "text-retracted    bg-retracted-dim    border-retracted/25",    dot: "bg-retracted",    severity: 3 },
  CONTRADICTED:      { label: "Contradicted",        tailwind: "text-contradicted bg-contradicted-dim border-contradicted/25", dot: "bg-contradicted", severity: 2 },
  NO_ACCESS:         { label: "No access",           tailwind: "text-not-found    bg-not-found-dim    border-not-found/25",    dot: "bg-not-found",    severity: 5 },
  NEEDS_REVIEW:      { label: "Needs review",        tailwind: "text-mismatch     bg-mismatch-dim     border-mismatch/25",     dot: "bg-mismatch",     severity: 4 },
};

export const SEVERITY_ORDER: (SourceVerdict | SupportVerdict)[] = [
  "NOT_FOUND", "RETRACTED", "CONTRADICTED", "METADATA_MISMATCH",
  "UNSUPPORTED", "PARTIAL", "NEEDS_REVIEW", "NO_ACCESS",
  "UNVERIFIABLE_TYPE", "VERIFIED", "SUPPORTED",
];

export function worstVerdict(verdicts: (SourceVerdict | SupportVerdict)[]): SourceVerdict | SupportVerdict | null {
  for (const v of SEVERITY_ORDER) {
    if (verdicts.includes(v)) return v;
  }
  return verdicts[0] ?? null;
}

// Border-left color for citation cards
export const VERDICT_BORDER_COLOR: Record<string, string> = {
  VERIFIED:          "border-l-verified",
  METADATA_MISMATCH: "border-l-partial",
  NOT_FOUND:         "border-l-not-found",
  RETRACTED:         "border-l-retracted",
  UNVERIFIABLE_TYPE: "border-l-not-found",
  SUPPORTED:         "border-l-verified",
  PARTIAL:           "border-l-partial",
  UNSUPPORTED:       "border-l-retracted",
  CONTRADICTED:      "border-l-contradicted",
  NO_ACCESS:         "border-l-not-found",
  NEEDS_REVIEW:      "border-l-mismatch",
};
