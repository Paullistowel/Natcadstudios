"use client";

import { useRef } from "react";
import { gsap, useGSAP, whenMotionOK } from "@/lib/motion";

/** Restrained entrance for a section's children marked `data-in`, and slow drift for media marked `data-drift`. */
export function Reveal({ children, className }: { children: React.ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(() => whenMotionOK(() => {
    gsap.utils.toArray<HTMLElement>("[data-in]", root.current).forEach((el) => {
      const scale = el.dataset.in === "pop" ? 0.82 : 1;
      gsap.fromTo(el, { y: scale < 1 ? 0 : 34, scale, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: scale < 1 ? 1 : 0.9, delay: Number(el.dataset.delay) || 0, ease: "power3.out", clearProps: "transform,opacity", scrollTrigger: { trigger: el, start: "top 92%", once: true } });
    });
    gsap.utils.toArray<HTMLElement>("[data-drift]", root.current).forEach((el) => {
      gsap.fromTo(el, { yPercent: -5 }, { yPercent: 5, ease: "none", scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: true } });
    });
  }), { scope: root });
  return <div ref={root} className={className}>{children}</div>;
}
