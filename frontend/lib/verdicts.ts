import type { SourceVerdict, SupportVerdict } from "./types";

interface VerdictUI {
  label: string;
  color: string;
  bg: string;
  icon: string;
  severity: number;
}

export const VERDICT_UI: Record<SourceVerdict | SupportVerdict, VerdictUI> = {
  VERIFIED:          { label: "Source verified",              color: "#16a34a", bg: "#f0fdf4", icon: "check-circle",   severity: 0 },
  METADATA_MISMATCH: { label: "Details don't match",          color: "#d97706", bg: "#fffbeb", icon: "alert-triangle", severity: 2 },
  NOT_FOUND:         { label: "Not found: likely fabricated", color: "#dc2626", bg: "#fef2f2", icon: "x-circle",       severity: 1 },
  RETRACTED:         { label: "Retracted",                    color: "#7f1d1d", bg: "#fef2f2", icon: "ban",            severity: 0 },
  UNVERIFIABLE_TYPE: { label: "Can't verify (not indexed)",   color: "#6b7280", bg: "#f9fafb", icon: "help-circle",   severity: 5 },
  SUPPORTED:         { label: "Supports the claim",           color: "#16a34a", bg: "#f0fdf4", icon: "check",          severity: 0 },
  PARTIAL:           { label: "Partly supports",              color: "#f59e0b", bg: "#fffbeb", icon: "minus-circle",   severity: 4 },
  UNSUPPORTED:       { label: "Doesn't support the claim",    color: "#ea580c", bg: "#fff7ed", icon: "x",             severity: 3 },
  CONTRADICTED:      { label: "Contradicts the claim",        color: "#c026d3", bg: "#fdf4ff", icon: "arrow-left-right", severity: 2 },
  NO_ACCESS:         { label: "Can't check: no accessible text", color: "#6b7280", bg: "#f9fafb", icon: "lock",       severity: 5 },
  NEEDS_REVIEW:      { label: "Needs human review",           color: "#2563eb", bg: "#eff6ff", icon: "eye",           severity: 4 },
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
