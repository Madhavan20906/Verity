"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** True once a request to the free backend has gone 5 s without an answer (Render sleeps when idle). */
export function useWaking(): [boolean, <T>(p: Promise<T>) => Promise<T>] {
  const [waking, setWaking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const watch = useCallback(<T,>(p: Promise<T>) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setWaking(true), 5000);
    return p.finally(() => { clearTimeout(timer.current); setWaking(false); });
  }, []);
  return [waking, watch];
}

export const WAKING_TEXT = "Waking the free server, this can take about a minute.";
