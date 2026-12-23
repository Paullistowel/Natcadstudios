"use client";

/*
 * Motion for the industry pages, on GSAP. Each piece is complete and static under reduced motion.
 *   IndustryHeroMotion: headline lines rise, hex cells pop in, the honeycomb drifts on scroll, the cluster tilts with
 *   the pointer.
 *   WordReveal: Magic UI "Text Reveal" (21st.dev), rebuilt: a statement lights up word by word as it is read.
 *   DrawList: ruled rows whose rules draw in and whose text rises (Aceternity "Tracing Beam", simplified).
 */

import { useRef } from "react";
import { gsap, useGSAP, whenMotionOK } from "@/lib/motion";
import { cn } from "@/components/ui/cn";

export function IndustryHeroMotion({ children, className }: { children: React.ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(() => whenMotionOK(() => {
    const q = gsap.utils.selector(root);
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    tl.fromTo(q("[data-line] > span"), { yPercent: 105 }, { yPercent: 0, duration: 1.1, stagger: 0.12 }, 0.1)
      .fromTo(q("[data-up]"), { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, stagger: 0.1 }, 0.45)
      .fromTo(q("[data-cell]"), { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 1.1, stagger: 0.09, ease: "expo.out", clearProps: "transform" }, 0.3)
      .fromTo(q("[data-outline]"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.6, ease: "power2.inOut" }, 0.5);
    gsap.to(q("[data-comb]"), { yPercent: -12, ease: "none", scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true } });
    const cluster = q("[data-cluster]")[0] as HTMLElement | undefined;
    if (cluster && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      const rx = gsap.quickTo(cluster, "rotationX", { duration: 1.2, ease: "power3.out" });
      const ry = gsap.quickTo(cluster, "rotationY", { duration: 1.2, ease: "power3.out" });
      const move = (e: PointerEvent) => { const b = root.current!.getBoundingClientRect(); rx(-((e.clientY - b.top) / b.height - 0.5) * 6); ry(((e.clientX - b.left) / b.width - 0.5) * 8); };
      root.current!.addEventListener("pointermove", move);
      return () => root.current?.removeEventListener("pointermove", move);
    }
  }), { scope: root });
  return <div ref={root} className={className}>{children}</div>;
}

export function WordReveal({ text, className }: { text: string; className?: string }) {
  const root = useRef<HTMLParagraphElement>(null);
  useGSAP(() => whenMotionOK(() => {
    gsap.fromTo(root.current!.querySelectorAll("span"), { opacity: 0.14 }, { opacity: 1, ease: "none", stagger: 0.06, scrollTrigger: { trigger: root.current, start: "top 80%", end: "bottom 45%", scrub: 0.6 } });
  }), { scope: root });
  const words = text.split(/\s+/);
  return <p ref={root} className={className}>{words.map((w, i) => <span key={i}>{w}{i < words.length - 1 ? " " : ""}</span>)}</p>;
}

export function DrawList({ items, className, numbered }: { items: string[]; className?: string; numbered?: boolean }) {
  const root = useRef<HTMLOListElement>(null);
  useGSAP(() => whenMotionOK(() => {
    gsap.utils.toArray<HTMLElement>("li", root.current).forEach((li) => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: li, start: "top 88%", once: true } });
      tl.fromTo(li.querySelector("[data-rule]"), { scaleX: 0 }, { scaleX: 1, duration: 1, ease: "power3.inOut" })
        .fromTo(li.querySelectorAll("[data-rise]"), { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.06 }, 0.2);
    });
  }), { scope: root });
  return (
    <ol ref={root} className={className}>
      {items.map((u, i) => (
        <li key={u} className="relative">
          <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-ink/10"><span data-rule className="absolute inset-0 origin-left bg-ink/60" /></span>
          <span className={cn("grid gap-x-6 py-5 lg:py-6", numbered && "grid-cols-[3rem_1fr]")}>
            {numbered && <span data-rise className="pt-1.5 font-mono text-[13px] text-mist">{String(i + 1).padStart(2, "0")}</span>}
            <span data-rise className="text-[clamp(1.2rem,1.75vw,1.75rem)] font-medium leading-[1.2] tracking-[-0.03em] text-ink">{u}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
