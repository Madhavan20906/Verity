import { VERDICT_UI } from "@/lib/verdicts";
import type { SourceVerdict, SupportVerdict } from "@/lib/types";

interface Props {
  verdict: SourceVerdict | SupportVerdict;
  size?: "sm" | "md";
}

export function VerdictBadge({ verdict, size = "md" }: Props) {
  const ui = VERDICT_UI[verdict];
  if (!ui) return null;
  return (
    <span className={`verdict-badge border ${ui.tailwind} ${size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs"}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ui.dot}`} />
      {ui.label}
    </span>
  );
}
