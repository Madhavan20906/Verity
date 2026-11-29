"use client";
import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";

/** Reduced-motion preference, false until mounted so server and client render the same first frame. */
export function useReduced(): boolean {
  const pref = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted && !!pref;
}
