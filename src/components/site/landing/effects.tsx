"use client";

/*
 * Motion patterns adapted from 21st.dev community components, rebuilt on GSAP + CSS (no extra packages):
 *   ContainerScroll  ← "Container Scroll Animation" by Manu Arora (Aceternity UI): a frame tilts in 3D and settles flat on scroll.
 *   ScrollExpand     ← "Scroll media expansion hero" by Arunachalam: media grows from an inset frame to full width on scroll.
 *   Spotlight        ← "Spotlight Card" by Hossain Jahed (Moderato): a glow follows the pointer, driven by CSS variables.
 *   Marquee          ← "Edge Blur Marquee Hero" by Cycloto: an endless row that fades out at both edges.
 * Each one is complete and static under reduced motion.
 */

import { useEffect, useRef } from "react";
import { gsap, ScrollTrigger, useGSAP, whenMotionOK } from "@/lib/motion";
import { cn } from "@/components/ui/cn";

export function ContainerScroll({ children, className }: { children: React.ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(() => whenMotionOK(() => {
    const card = root.current!.querySelector<HTMLElement>("[data-tilt]")!;
    gsap.fromTo(card, { rotationX: 24, scale: 0.9, yPercent: 4 }, { rotationX: 0, scale: 1, yPercent: 0, ease: "none", scrollTrigger: { trigger: root.current, start: "top 95%", end: "top 15%", scrub: 0.6 } });
  }), { scope: root });
  return (
    <div ref={root} className={cn("[perspective:1400px]", className)}>
      <div data-tilt className="origin-[50%_0%] will-change-transform [transform-style:preserve-3d]">{children}</div>
    </div>
  );
}

export function ScrollExpand({ children, className, from = 0.62 }: { children: React.ReactNode; className?: string; from?: number }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(() => whenMotionOK(() => {
    const frame = root.current!.querySelector<HTMLElement>("[data-expand]")!;
    const inset = `${((1 - from) * 50).toFixed(1)}%`;
    const wide = window.matchMedia("(min-width: 1024px)").matches;
    // Pinned on desktop; on phones it simply opens while passing through, so scrolling stays natural.
    gsap.fromTo(frame, { clipPath: `inset(10% ${inset} 10% ${inset} round 10px)` }, { clipPath: "inset(0% 0% 0% 0% round 0px)", ease: "none",
      scrollTrigger: wide ? { trigger: root.current, start: "center center", end: "+=80%", scrub: 0.5, pin: true, anticipatePin: 1 } : { trigger: root.current, start: "top 90%", end: "center 45%", scrub: 0.5 } });
  }), { scope: root });
  return <div ref={root} className={className}><div data-expand className="relative size-full overflow-hidden">{children}</div></div>;
}

export function Spotlight({ children, className, as: Tag = "div", tone = "dark" }: { children: React.ReactNode; className?: string; as?: "div" | "li" | "article"; tone?: "dark" | "light" }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const move = (e: PointerEvent) => { const b = el.getBoundingClientRect(); el.style.setProperty("--sx", `${e.clientX - b.left}px`); el.style.setProperty("--sy", `${e.clientY - b.top}px`); };
    el.addEventListener("pointermove", move);
    return () => el.removeEventListener("pointermove", move);
  }, []);
  return <Tag ref={ref as never} className={cn("spot relative isolate overflow-hidden", tone === "light" ? "spot-light" : "spot-dark", className)}>{children}</Tag>;
}

export function Marquee({ items, className }: { items: string[]; className?: string }) {
  const row = [...items, ...items];
  return (
    <div className={cn("marquee overflow-hidden", className)} aria-label={items.join(", ")} role="group">
      <ul aria-hidden className="marquee-track flex w-max">{row.map((t, i) => <li key={i} className="flex items-center gap-10 whitespace-nowrap pr-10">{t}<span className="size-2 rotate-45 border border-current opacity-50" /></li>)}</ul>
    </div>
  );
}

/** A hairline that fills as the reader moves through a list: progress without hijacking the scroll. */
export function ProgressRail({ children, className }: { children: React.ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(() => whenMotionOK(() => {
    gsap.fromTo(root.current!.querySelector("[data-fill]"), { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { trigger: root.current, start: "top 65%", end: "bottom 65%", scrub: 0.4 } });
    // Each step lights up as the line reaches it.
    gsap.utils.toArray<HTMLElement>("li", root.current).forEach((li) => ScrollTrigger.create({ trigger: li, start: "top 65%", toggleClass: { targets: li, className: "is-on" } }));
  }), { scope: root });
  return (
    <div ref={root} className={cn("relative", className)}>
      <div aria-hidden className="absolute bottom-0 left-[19px] top-0 w-px bg-ink/15"><div data-fill className="size-full origin-top bg-[var(--cta)]" /></div>
      {children}
    </div>
  );
}

/** Media that settles from a slight zoom to rest as its section scrolls into view. */
export function Settle({ children, className }: { children: React.ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(() => whenMotionOK(() => {
    gsap.fromTo(root.current, { scale: 1.14 }, { scale: 1, ease: "none", scrollTrigger: { trigger: root.current!.parentElement, start: "top bottom", end: "bottom bottom", scrub: true } });
  }), { scope: root });
  return <div ref={root} className={cn("will-change-transform", className)}>{children}</div>;
}
