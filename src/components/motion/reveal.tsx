"use client";

import { useRef } from "react";
import { EASE, gsap, useGSAP, whenMotionOK } from "@/lib/motion";

/**
 * Staggered reveal for children marked [data-reveal]. Visible by default (no-JS / reduced motion).
 * variant "rise" = fade + lift, "mask" = clip-path wipe upward (images / panels).
 */
export function Reveal({
  children,
  className,
  stagger = 0.08,
  variant = "rise",
  start = "top 84%",
}: {
  children: React.ReactNode;
  className?: string;
  stagger?: number;
  variant?: "rise" | "mask";
  start?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () =>
      whenMotionOK(() => {
        const items = ref.current?.querySelectorAll<HTMLElement>("[data-reveal]");
        if (!items?.length) return;
        const from =
          variant === "mask"
            ? { clipPath: "inset(100% 0% 0% 0%)", y: 24 }
            : { autoAlpha: 0, y: 32 };
        const to = variant === "mask" ? { clipPath: "inset(0% 0% 0% 0%)", y: 0 } : { autoAlpha: 1, y: 0 };
        gsap.fromTo(items, from, { ...to, duration: 1.1, ease: EASE.out, stagger, scrollTrigger: { trigger: ref.current, start, once: true } });
      }),
    { scope: ref },
  );
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
