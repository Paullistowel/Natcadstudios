"use client";

/*
 * Animated Testimonials — pattern from Aceternity UI's component of the same name, rebuilt on GSAP and CSS
 * (no library code copied, no new dependency). A stack of pictures: the active one comes to the front with a
 * small lift, the rest sit behind at fixed angles. The quote fades in word by word. Previous and next buttons,
 * arrow keys while focused, and optional autoplay that pauses on hover or focus and never runs with reduced motion.
 * Rotations are fixed per index (not random) so the server and client render the same markup.
 */

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { gsap, prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/components/ui/cn";

export type Testimonial = { quote: string; name: string; designation: string; src: string; alt: string; href?: string };

const ROT = [-7, 5, -3, 8, -5, 3, -8, 6];

export function AnimatedTestimonials({ testimonials, autoplay = false, dark = false, className }: {
  testimonials: Testimonial[]; autoplay?: boolean; dark?: boolean; className?: string;
}) {
  const [active, setActive] = useState(0);
  const [hold, setHold] = useState(false);
  const imgs = useRef<(HTMLDivElement | null)[]>([]);
  const first = useRef(true);
  const n = testimonials.length;
  const go = useCallback((d: number) => setActive((a) => (a + d + n) % n), [n]);

  useEffect(() => {
    if (!autoplay || hold || n < 2 || prefersReducedMotion()) return;
    const t = setTimeout(() => go(1), 6000);
    return () => clearTimeout(t);
  }, [autoplay, hold, active, go, n]);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = imgs.current[active];
    if (!el || prefersReducedMotion()) return;
    gsap.fromTo(el, { y: 0 }, { keyframes: { y: [0, -56, 0] }, duration: 0.6, ease: "power2.inOut" });
  }, [active]);

  if (!n) return null;
  const t = testimonials[active];

  return (
    <div
      className={cn("grid gap-x-[6vw] gap-y-12 md:grid-cols-2 md:items-center", className)}
      onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)} onBlur={() => setHold(false)}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}
    >
      <div className="relative mx-auto aspect-[4/5] w-full max-w-[460px] md:mx-0">
        {testimonials.map((x, i) => {
          const on = i === active;
          const dist = Math.min(Math.abs(i - active), n - Math.abs(i - active));
          return (
            <div
              key={x.src + i}
              ref={(el) => { imgs.current[i] = el; }}
              aria-hidden={!on}
              className="absolute inset-0 origin-bottom transition-[transform,opacity,filter] duration-500 ease-[cubic-bezier(.215,.61,.355,1)]"
              style={{
                zIndex: on ? 40 : 30 - dist,
                opacity: on ? 1 : dist > 2 ? 0 : 0.75,
                transform: on ? "rotate(0deg) scale(1)" : `rotate(${ROT[i % ROT.length]}deg) scale(0.94)`,
                filter: on ? "none" : "saturate(.5) brightness(.92)",
              }}
            >
              <Image src={x.src} alt={on ? x.alt : ""} fill sizes="(min-width: 768px) 460px, 90vw" className="rounded-[18px] object-cover shadow-[0_30px_60px_-30px_rgba(10,14,18,.55)]" />
            </div>
          );
        })}
      </div>

      <div className="flex min-h-[320px] flex-col justify-between">
        <div key={active} aria-live="polite" className="at-in">
          <p className={cn("lp-h3", dark ? "text-white" : "text-ink")}>{t.name}</p>
          <p className={cn("mt-1 text-[15px]", dark ? "text-white/55" : "text-mist")}>{t.designation}</p>
          <blockquote className={cn("mt-8 text-[clamp(1.25rem,1.9vw,1.75rem)] leading-[1.4] tracking-[-0.01em]", dark ? "text-white/85" : "text-ink-2")}>
            {t.quote.split(" ").map((w, i) => (
              <span key={i} className="at-word inline-block" style={{ animationDelay: `${i * 0.022}s` }}>{w}&nbsp;</span>
            ))}
          </blockquote>
          {t.href && (
            <Link href={t.href} className={cn("mt-8 inline-flex items-center gap-2 text-[15px] underline-offset-4 hover:underline", dark ? "text-white" : "text-ink")}>
              View the project <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
        <div className="mt-10 flex items-center gap-3">
          {[[-1, ArrowLeft, "Previous"], [1, ArrowRight, "Next"]].map(([d, Icon, label]) => {
            const I = Icon as typeof ArrowLeft;
            return (
              <button key={label as string} type="button" onClick={() => go(d as number)} aria-label={label as string}
                className={cn("group grid size-11 place-items-center rounded-full transition-colors", dark ? "bg-white/10 text-white hover:bg-white/20" : "bg-ink/[.07] text-ink hover:bg-ink hover:text-white")}>
                <I className={cn("size-5 transition-transform duration-300", d === 1 ? "group-hover:-rotate-12" : "group-hover:rotate-12")} aria-hidden />
              </button>
            );
          })}
          <span className={cn("ml-3 font-mono text-[13px] tabular-nums", dark ? "text-white/50" : "text-mist")}>
            {String(active + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
          </span>
        </div>
      </div>
    </div>
  );
}
