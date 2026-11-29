"use client";
import { useEffect, useRef, useState } from "react";

/** Below 1200px the dossier is a sheet: from the right on tablets, from the bottom on phones. */
export function DossierSheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const [tall, setTall] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (open) head.current?.focus(); else setTall(false); }, [open]);
  if (!open) return null;
  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-labelledby="sheet-title"
      className="settle no-print fixed inset-x-0 bottom-0 z-40 flex flex-col rounded-t-sheet border-t border-rule bg-paper shadow-[0_-12px_32px_-16px_rgb(28_27_24/0.35)] md:inset-y-0 md:left-auto md:right-0 max-h-[var(--sheet-max)] md:h-full md:max-h-none md:w-[440px] md:rounded-none md:border-l md:border-t-0"
      style={{ "--sheet-max": tall ? "94vh" : "72vh" } as React.CSSProperties}
    >
      <div className="flex items-center gap-2 border-b border-rule px-4 py-2.5">
        <button
          type="button"
          onClick={() => setTall((t) => !t)}
          className="mx-auto h-5 w-14 md:hidden"
          aria-label={tall ? "Shrink panel" : "Expand panel"}
        >
          <span className="mx-auto block h-1 w-10 rounded-full bg-rule-strong" />
        </button>
      </div>
      <div className="flex items-baseline justify-between px-4 pt-3">
        <h2 id="sheet-title" ref={head} tabIndex={-1} className="smallcaps text-graphite">{title}</h2>
        <button type="button" onClick={onClose} className="btn-ghost">Close<kbd className="mono ml-1 text-2xs text-pencil">Esc</kbd></button>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-8 pt-3">{children}</div>
    </aside>
  );
}
