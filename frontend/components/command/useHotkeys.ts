"use client";
import { useEffect, useRef } from "react";

type Handler = (e: KeyboardEvent) => void;

/** Single-key shortcuts, ignored while typing. "mod+k" matches ⌘K and Ctrl+K. */
export function useHotkeys(map: Record<string, Handler>) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        const h = ref.current["mod+k"];
        if (h) { e.preventDefault(); h(e); }
        return;
      }
      // Leave keys to open dialogs (their own Escape closes them) and to text fields.
      if (typing || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const h = ref.current[e.key] ?? ref.current[e.key.toLowerCase()];
      if (!h) return;
      if (e.key !== "Escape") e.preventDefault();
      h(e);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
}
