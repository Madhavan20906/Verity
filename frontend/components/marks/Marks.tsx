// Proofreader's marks, drawn with a slightly uneven hand. Not icons: each verdict has its own shape,
// so a mark reads in grayscale and on paper as well as on screen.
import { VERDICTS, pigment, type MarkKind, type Verdict } from "@/lib/verdicts";

interface MarkProps {
  size?: number;
  /** Ink the strokes in on mount. */
  animate?: boolean;
  /** Accessible name. Omit when a visible label sits next to the mark. */
  label?: string;
  className?: string;
  color?: string;
}

function Svg({ size = 20, label, className, color, children }: MarkProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={color ? { color } : undefined}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {children}
    </svg>
  );
}

const stroke = (animate?: boolean, i = 0) =>
  animate ? { pathLength: 1, className: "ink-draw", style: { animationDelay: `${i * 90}ms` } } : {};

export const MarkTick = (p: MarkProps) => (
  <Svg {...p}><path d="M3.9 10.9c1.5 1.1 2.8 2.7 3.9 4.5 1.8-4.3 4.6-8.1 8.4-11" {...stroke(p.animate)} /></Svg>
);

export const MarkQuery = (p: MarkProps) => (
  <Svg {...p}>
    <path d="M10.3 2.7c4.2-.1 7.2 3 7.1 7.4-.1 4.3-3.2 7.3-7.5 7.3-4.3-.1-7.2-3.1-7.1-7.5.1-3.9 2.8-7.1 7.9-7.1" {...stroke(p.animate)} />
    <path d="M7.8 8.1c.1-1.6 1.2-2.4 2.5-2.3 1.4.1 2.3 1.1 2.1 2.4-.2 1.2-2 1.7-2.2 3.3" {...stroke(p.animate, 1)} />
    <circle cx="10.1" cy="14.1" r="0.55" fill="currentColor" stroke="none" />
  </Svg>
);

export const MarkCaret = (p: MarkProps) => (
  <Svg {...p}><path d="M3.8 15.6c2.2-3.6 4.2-7 6.3-10.8 2 3.7 3.9 7.2 6.1 10.6" {...stroke(p.animate)} /></Svg>
);

export const MarkNotEqual = (p: MarkProps) => (
  <Svg {...p}>
    <path d="M3.5 8.1c4-.3 9-.1 13-.2" {...stroke(p.animate)} />
    <path d="M3.6 12.3c4-.2 8.8.1 12.8-.2" {...stroke(p.animate, 1)} />
    <path d="M13.1 3.5c-2 4.4-4 8.8-6 13" {...stroke(p.animate, 2)} />
  </Svg>
);

export const MarkBracket = (p: MarkProps) => (
  <Svg {...p}>
    <path d="M7.2 3.4H4.4c0 4.4-.1 8.7.1 13.1h2.6" {...stroke(p.animate)} />
    <path d="M12.8 3.6h2.8c.1 4.3 0 8.6-.1 12.9h-2.7" {...stroke(p.animate, 1)} />
  </Svg>
);

export const MarkHollow = (p: MarkProps) => (
  <Svg {...p}><path d="M10.2 4.4c3.2 0 5.4 2.4 5.4 5.7 0 3.1-2.5 5.6-5.7 5.5-3.1-.1-5.4-2.5-5.3-5.7.1-3 2.4-5.5 5.9-5.4" {...stroke(p.animate)} /></Svg>
);

/** Rail-sized stamp: a tilted inked box. The full stamp is StampRetracted. */
export const MarkStamp = (p: MarkProps) => (
  <Svg {...p}>
    <g transform="rotate(-8 10 10)">
      <path d="M2.6 6.2h14.9v7.7H2.5z" {...stroke(p.animate)} />
      <path d="M5 10h10" strokeWidth={2.2} {...stroke(p.animate, 1)} />
    </g>
  </Svg>
);

const BY_KIND: Record<MarkKind, (p: MarkProps) => React.JSX.Element> = {
  tick: MarkTick, query: MarkQuery, caret: MarkCaret, notequal: MarkNotEqual, bracket: MarkBracket, hollow: MarkHollow, stamp: MarkStamp,
};

/** The mark for a verdict, inked in its pigment. Null verdict = pending (a faint pencil dot). */
export function VerdictMark({ verdict, ...p }: MarkProps & { verdict: Verdict | null }) {
  if (!verdict)
    return (
      <Svg {...p} color={p.color ?? "rgb(var(--pencil))"}>
        <circle cx="10" cy="10" r="1.6" fill="currentColor" stroke="none" />
      </Svg>
    );
  const Mark = BY_KIND[VERDICTS[verdict].mark];
  return <Mark {...p} color={p.color ?? pigment(verdict)} />;
}
