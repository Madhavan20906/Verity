/** Reading head that moves down the manuscript as citations finish. Tied to progress, never looping. */
export function ScanLine({ progress }: { progress: number }) {
  const pct = Math.max(0, Math.min(1, progress)) * 100;
  return (
    <>
      {/* One element moving through a tall box, so the motion is a transform of a fixed-size layer. */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden motion-reduce:hidden" aria-hidden="true">
        <div
          className="absolute inset-x-0 top-0 h-full"
          style={{ transform: `translateY(${pct}%)`, transition: "transform 700ms cubic-bezier(0.2, 0.8, 0.2, 1)" }}
        >
          <div className="h-6 -translate-y-full" style={{ background: "linear-gradient(to bottom, transparent, rgb(var(--accent) / 0.08))" }} />
          <div className="-mt-6 h-px translate-y-0 bg-accent" />
        </div>
      </div>
      {/* Reduced motion: a static progress rule instead of a moving line. */}
      <div className="absolute inset-x-0 top-0 hidden h-0.5 bg-rule motion-reduce:block" aria-hidden="true">
        <div className="h-full bg-accent" style={{ width: `${Math.round(pct)}%` }} />
      </div>
    </>
  );
}
