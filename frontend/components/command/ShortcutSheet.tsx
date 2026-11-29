"use client";
import { useEffect, useRef } from "react";

const KEYS: [string, string][] = [
  ["J / K", "Next / previous finding"],
  ["Enter", "Open or close the selected slip"],
  ["A", "Agree with the selected finding"],
  ["O", "Override the selected finding"],
  ["F", "Filter by verdict"],
  ["/", "Search the essay"],
  ["Esc", "Clear the selection"],
  ["⌘K / Ctrl K", "Command palette"],
  ["?", "This card"],
];

/** The keyboard card, typeset like an erratum slip. Native <dialog> handles focus and Escape. */
export function ShortcutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      aria-labelledby="keys-title"
      className="w-[min(92vw,420px)] rounded-sheet border border-rule bg-paper-raised p-0 text-ink shadow-lift backdrop:bg-ink/20"
    >
      <div className="p-6">
        <p className="section-label">Reviewer’s keys</p>
        <h2 id="keys-title" className="mt-3 font-display text-xl">Review without the mouse</h2>
        <table className="mt-5 w-full border-y border-ink text-sm">
          <tbody>
            {KEYS.map(([k, d]) => (
              <tr key={k} className="border-b border-rule last:border-0">
                <td className="py-2 pr-4"><kbd className="mono whitespace-nowrap rounded border border-rule-strong bg-paper px-1.5 py-0.5 text-xs">{k}</kbd></td>
                <td className="py-2 font-serif text-base">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" onClick={onClose} className="btn-text mt-5">Close</button>
      </div>
    </dialog>
  );
}
