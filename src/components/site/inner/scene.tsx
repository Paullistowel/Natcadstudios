"use client";

import { createContext, useContext, useRef } from "react";
import { gsap, useGSAP, whenMotionOK } from "@/lib/motion";
import { cn } from "@/components/ui/cn";

type Progress = { value: number; listeners: Set<() => void> };
const Ctx = createContext<Progress | null>(null);

/** Scroll progress of the surrounding Scene (0 to 1), as a mutable object for canvases that redraw on change. */
export const useScene = () => useContext(Ctx);

/**
 * Immersive stage for backdrops other than the film: `backdrop` stays fixed at full-viewport size while `children`
 * scroll over it. Native scrolling. Progress is published as the CSS variable --p on the stage and through useScene().
 * Reduced motion: --p rests at `rest`, so the backdrop is a still.
 */
export function Scene({ backdrop, children, className, ground = "bg-night", dark = true, rest = 0.35 }: {
  backdrop: React.ReactNode; children: React.ReactNode; className?: string; ground?: string; dark?: boolean; rest?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  const progress = useRef<Progress>({ value: rest, listeners: new Set() });
  useGSAP(() => whenMotionOK(() => {
    const el = root.current!, p = progress.current, s = { v: 0 };
    const put = () => { p.value = s.v; el.style.setProperty("--p", s.v.toFixed(4)); p.listeners.forEach((f) => f()); };
    put();
    gsap.to(s, { v: 1, ease: "none", onUpdate: put, scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: 0.5 } });
    return () => { p.value = rest; el.style.setProperty("--p", String(rest)); };
  }), { scope: root });
  return (
    <Ctx.Provider value={progress.current}>
      <div ref={root} data-header-theme={dark ? "dark" : undefined} className={cn("bleed relative isolate", dark ? "theme-night" : "text-ink", className)} style={{ "--p": rest } as React.CSSProperties}>
        <div className={cn("sticky top-0 -ml-[var(--rail)] h-[100svh] overflow-hidden", ground)}>{backdrop}</div>
        <div className="relative -mt-[100svh]">{children}</div>
      </div>
    </Ctx.Provider>
  );
}

const AT = {
  tl: "items-start justify-start", tr: "items-start justify-end", bl: "items-end justify-start", br: "items-end justify-end",
  cl: "items-center justify-start", cr: "items-center justify-end", bc: "items-end justify-center",
} as const;

/** One viewport of scroll holding a single short block. The space around it is the point: the backdrop stays visible. */
export function Beat({ at = "bl", tall, className, children, ...rest }: { at?: keyof typeof AT; tall?: boolean } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn("pointer-events-none flex px-5 pb-[calc(var(--bar)+20px)] pt-6 sm:px-8 lg:px-10 lg:pb-10 lg:pt-[calc(var(--header-h)+1rem)] [&>*]:pointer-events-auto", tall ? "min-h-[150svh]" : "min-h-[100svh]", AT[at], className)} {...rest}>{children}</section>
  );
}

const HERO = {
  apart: "justify-between",
  cross: "justify-between lg:[&>*:last-child]:self-end",
  base: "justify-between lg:flex-row lg:items-end",
  stack: "justify-between lg:justify-center lg:gap-10",
} as const;

/** First viewport of a page: a headline block and a short glass lead, both visible without scrolling. */
export function Hero({ layout = "apart", className, children }: { layout?: keyof typeof HERO; className?: string; children: React.ReactNode }) {
  return <header className={cn("pointer-events-none flex min-h-[100svh] flex-col gap-8 px-5 pb-[calc(var(--bar)+20px)] pt-6 sm:px-8 lg:px-10 lg:pb-10 lg:pt-[calc(var(--header-h)+0.25rem)] [&>*]:pointer-events-auto", HERO[layout], className)}>{children}</header>;
}
