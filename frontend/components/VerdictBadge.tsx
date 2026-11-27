import { VERDICT_UI } from "@/lib/verdicts";
import type { SourceVerdict, SupportVerdict } from "@/lib/types";
import { clsx } from "clsx";

interface Props {
  verdict: SourceVerdict | SupportVerdict;
  size?: "sm" | "md";
}

const ICONS: Record<string, string> = {
  "check-circle": "✓", "check": "✓", "x-circle": "✗", "x": "✗",
  "alert-triangle": "⚠", "ban": "⊘", "help-circle": "?",
  "lock": "🔒", "eye": "👁", "minus-circle": "−", "arrow-left-right": "⇄",
};

export function VerdictBadge({ verdict, size = "md" }: Props) {
  const ui = VERDICT_UI[verdict];
  if (!ui) return null;
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full font-semibold",
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-xs",
      )}
      style={{ color: ui.color, backgroundColor: ui.bg }}
    >
      <span aria-hidden>{ICONS[ui.icon] ?? "•"}</span>
      {ui.label}
    </span>
  );
}
