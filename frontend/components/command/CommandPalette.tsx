"use client";
import { Command } from "cmdk";
import { VerdictMark } from "@/components/marks/Marks";
import { VERDICTS, type Verdict } from "@/lib/verdicts";

export interface PaletteItem { id: string; group: string; label: string; hint?: string; verdict?: Verdict | null; run: () => void }

/** ⌘K palette. Loaded lazily from the report page. */
export default function CommandPalette({ open, onOpenChange, items }: { open: boolean; onOpenChange: (o: boolean) => void; items: PaletteItem[] }) {
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="Command palette"
      overlayClassName="fixed inset-0 z-50 bg-ink/20"
      contentClassName="fixed left-1/2 top-[14vh] z-50 w-[min(92vw,560px)] -translate-x-1/2 overflow-hidden rounded-sheet border border-rule bg-paper-raised shadow-lift"
    >
      <Command.Input placeholder="Jump to a finding, filter, or run a command…" className="field border-rule px-4 py-3.5 text-md" />
      <Command.List className="max-h-[52vh] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-6 font-serif text-graphite">Nothing matches.</Command.Empty>
        {groups.map((g) => (
          <Command.Group key={g} heading={g} className="[&_[cmdk-group-heading]]:smallcaps [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-graphite">
            {items.filter((i) => i.group === g).map((i) => (
              <Command.Item
                key={i.id}
                value={`${i.group} ${i.label} ${i.hint ?? ""}`}
                onSelect={() => { onOpenChange(false); i.run(); }}
                className="flex cursor-pointer items-center gap-3 rounded px-2 py-2 text-base data-[selected=true]:bg-paper-sunk"
              >
                {i.verdict !== undefined && <VerdictMark verdict={i.verdict} size={16} />}
                <span className="flex-1 truncate">{i.label}</span>
                {i.hint && <span className="mono text-xs text-graphite">{i.hint}</span>}
                {i.verdict && <span className="sr-only">{VERDICTS[i.verdict].label}</span>}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command.Dialog>
  );
}
