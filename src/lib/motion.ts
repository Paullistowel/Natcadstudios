"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";

/**
 * Shared motion language. Mirrors the CSS tokens in globals.css (--ease-*, --dur-*).
 * Every animation must go through `whenMotionOK` (or gsap.matchMedia) so reduced-motion users get static content.
 */
gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

export const EASE = {
  out: "expo.out",
  inOut: "power3.inOut",
  liquid: "power4.inOut",
  soft: "power2.out",
} as const;

export const DUR = { fast: 0.16, base: 0.32, slow: 0.72, reveal: 1.05 } as const;

export const MOTION_OK = "(prefers-reduced-motion: no-preference)";
export const FINE_POINTER = "(hover: hover) and (pointer: fine)";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Run `setup` only when motion is allowed; returns a cleanup that reverts everything it created. */
export function whenMotionOK(setup: () => void | (() => void)) {
  const mm = gsap.matchMedia();
  mm.add(MOTION_OK, setup);
  return () => mm.revert();
}

export { gsap, ScrollTrigger, SplitText, useGSAP };
