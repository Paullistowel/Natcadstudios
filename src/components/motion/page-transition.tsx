"use client";

import { useRef } from "react";
import { ScrollTrigger, gsap, useGSAP, whenMotionOK } from "@/lib/motion";

let firstLoad = true;

/**
 * Route enter transition, used from a route-group `template.tsx` (templates re-mount on navigation): a tinted veil
 * clears from the new page. Skipped on the first load, so it never delays the largest paint, and under reduced motion.
 * Nothing here transforms the page itself: a transform would become the containing block of fixed and sticky children.
 */
export function PageTransition({ children, tone = "light" }: { children: React.ReactNode; tone?: "light" | "dark" }) {
  const veil = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    if (firstLoad) {
      firstLoad = false;
      return;
    }
    return whenMotionOK(() => {
      gsap.timeline({ onComplete: () => ScrollTrigger.refresh() })
        .set(veil.current, { display: "block", autoAlpha: 1 })
        .to(veil.current, { autoAlpha: 0, duration: 0.45, ease: "power2.out" })
        .set(veil.current, { display: "none" });
    });
  });
  return (
    <>
      <div ref={veil} aria-hidden className={`pointer-events-none fixed inset-0 z-[65] hidden ${tone === "dark" ? "bg-studio-bg" : "bg-night"}`} />
      {children}
    </>
  );
}
