// Editorial underline for one claim. Takes the claim's line boxes (from getClientRects) so it follows
// wrapped text, one stroke per line. Shape carries meaning; colour only reinforces it.
import type { UnderlineVariant } from "@/lib/verdicts";

export interface Rect { x: number; y: number; w: number; h: number }

function wave(x: number, y: number, w: number) {
  const step = 2.6;
  let d = `M${x.toFixed(1)} ${y.toFixed(1)} q${step / 2} -1.7 ${step} 0`;
  for (let i = step * 2; i <= w; i += step) d += ` t${step} 0`;
  return d;
}

function paths(variant: UnderlineVariant, r: Rect): string[] {
  const y = r.y + r.h - 1.5;
  const x2 = r.x + r.w;
  const hand = (dy: number) => `M${r.x.toFixed(1)} ${(y + dy + 0.3).toFixed(1)} Q${(r.x + r.w / 2).toFixed(1)} ${(y + dy - 0.5).toFixed(1)} ${x2.toFixed(1)} ${(y + dy + 0.2).toFixed(1)}`;
  switch (variant) {
    case "wavy": return [wave(r.x, y, r.w)];
    case "double": return [hand(-1.4), hand(1.6)];
    default: return [hand(0)];
  }
}

const DASH: Partial<Record<UnderlineVariant, string>> = { dotted: "0.1 3.6", dashed: "5 3.5", pending: "0.1 4" };

export function ClaimUnderline({
  rects, variant, color, animate = false, muted = false,
}: { rects: Rect[]; variant: UnderlineVariant; color: string; animate?: boolean; muted?: boolean }) {
  const dash = DASH[variant];
  const draw = animate && !dash;
  return (
    <g
      stroke={variant === "pending" ? "rgb(var(--pencil))" : color}
      strokeWidth={variant === "dotted" || variant === "pending" ? 1.9 : 1.3}
      strokeLinecap="round"
      fill="none"
      opacity={muted ? 0.35 : 1}
      className={animate && dash ? "ink-fade" : undefined}
      style={{ transition: "opacity 220ms var(--ease-enter)" }}
    >
      {rects.flatMap((r, i) =>
        paths(variant, r).map((d, j) => (
          <path
            key={`${i}-${j}`}
            d={d}
            strokeDasharray={dash}
            pathLength={draw ? 1 : undefined}
            className={draw ? "ink-draw-slow" : undefined}
            style={draw ? { animationDelay: `${i * 120 + j * 60}ms` } : undefined}
          />
        )),
      )}
    </g>
  );
}
