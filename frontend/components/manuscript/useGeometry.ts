"use client";
import { useLayoutEffect, useState, type RefObject } from "react";
import type { Rect } from "@/components/marks/ClaimUnderline";

export interface Geometry { rects: Map<string, Rect[]>; height: number }

/** Line boxes of every [data-claim] inside the container, relative to it. Re-measures on resize and font load. */
export function useClaimGeometry(ref: RefObject<HTMLElement | null>, key: string): Geometry {
  const [geo, setGeo] = useState<Geometry>({ rects: new Map(), height: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = el.getBoundingClientRect();
        const rects = new Map<string, Rect[]>();
        el.querySelectorAll<HTMLElement>("[data-claim]").forEach((span) => {
          const id = span.dataset.claim!;
          const list = rects.get(id) ?? [];
          for (const r of span.getClientRects())
            if (r.width > 1) list.push({ x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height });
          rects.set(id, list);
        });
        setGeo({ rects, height: box.height });
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    void document.fonts?.ready.then(measure);
    return () => { cancelAnimationFrame(frame); ro.disconnect(); };
  }, [ref, key]);

  return geo;
}

export function useMedia(query: string): boolean {
  const [match, setMatch] = useState(false);
  useLayoutEffect(() => {
    const mq = window.matchMedia(query);
    setMatch(mq.matches);
    const on = () => setMatch(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}
