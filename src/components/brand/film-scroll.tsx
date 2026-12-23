"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { still, STILLS, type StillId } from "@/content/film";
import { gsap, ScrollTrigger } from "@/lib/motion";
import { cn } from "@/components/ui/cn";

/** Scroll sequences cut from the owner's film (scripts/build_sequences.py): public/media/seq/<name>/<1440|720>/NNN.webp */
export const SEQUENCES = {
  outline: { frames: 44, poster: "outline-front" },
  explode: { frames: 36, poster: "exploded-wide" },
  gears: { frames: 30, poster: "gearset-top" },
  assemble: { frames: 28, poster: "assembled-hangar" },
  rollout: { frames: 48, poster: "rollout-tow" },
  flight: { frames: 46, poster: "takeoff" },
  /** Pod: parts leave in assembly order, return, then the pod turns. HARP: one turn. Both on a light ground. */
  pod: { frames: 64, poster: "pod-assembled" },
  harp: { frames: 40, poster: "harp-cuff" },
} as const satisfies Record<string, { frames: number; poster: StillId }>;
export type SequenceId = keyof typeof SEQUENCES;

/**
 * Immersive scroll stage: a sticky full-viewport film whose frames follow scroll position (native scrolling, nothing
 * hijacked), with `children` scrolling over it. Give the children the height; each part of `sequence` gets a share of
 * the scroll in proportion to its frame count.
 *
 * Loading: a poster still first, then every sixth frame outward from the current position, then the rest. Starts one
 * viewport before the stage.
 * Reduced motion: the poster stays put and the content reads as an ordinary section.
 */
export function FilmScroll({ sequence, children, className, shade = "rgb(6 12 18 / 0.18)", priority, from = 0, intro, poster: posterId }: {
  sequence: SequenceId[];
  children: React.ReactNode;
  className?: string;
  /** Flat tint over the film for legibility. Prefer <Glass> behind text to a heavy shade. */
  shade?: string;
  priority?: boolean;
  /** First frame used, for a sequence whose opening frames are empty. */
  from?: number;
  /** Plays `from` → `intro` by itself once loaded; scrolling then continues from `intro`. */
  intro?: number;
  /** Still behind the film. Choose one close to frame `from`, so the hand-over to the canvas isn't visible. */
  poster?: StillId;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = sequence.join(",");

  useEffect(() => {
    const el = root.current, cv = canvas.current, ctx = cv?.getContext("2d");
    if (!el || !cv || !ctx) return;
    const ids = key.split(",") as SequenceId[];
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const width = window.innerWidth * Math.min(devicePixelRatio, 2) > 1100 ? 1440 : 720;
      const urls = ids.flatMap((id) => Array.from({ length: SEQUENCES[id].frames }, (_, i) => `/media/seq/${id}/${width}/${String(i).padStart(3, "0")}.webp`));
      const imgs: (HTMLImageElement | undefined)[] = new Array(urls.length);
      const rest = intro ?? from;
      const state = { f: from, base: from, p: 0 };
      const mix = () => { state.f = state.base + (urls.length - 1 - rest) * state.p; draw(); };
      let drawn = -1, live = true;
      let play: gsap.core.Tween | undefined;

      const draw = (force = false) => {
        const want = Math.round(state.f);
        // Nearest decoded frame, so fast scrolling never shows a gap.
        let k = -1;
        for (let d = 0; d < urls.length && k < 0; d++) k = imgs[want - d] ? want - d : imgs[want + d] ? want + d : -1;
        if (k < 0 || (k === drawn && !force)) return;
        const im = imgs[k]!, s = Math.max(cv.width / im.width, cv.height / im.height);
        ctx.drawImage(im, (cv.width - im.width * s) / 2, (cv.height - im.height * s) / 2, im.width * s, im.height * s);
        if (drawn < 0) cv.style.opacity = "1";
        drawn = k;
      };
      const size = () => {
        const d = Math.min(devicePixelRatio, 1.5);
        cv.width = Math.round(cv.clientWidth * d);
        cv.height = Math.round(cv.clientHeight * d);
        draw(true);
      };
      const load = (i: number) => new Promise<void>((res) => {
        if (!live || imgs[i]) return res();
        const im = new window.Image();
        im.src = urls[i];
        im.decode().then(() => { if (live) { imgs[i] = im; draw(); } }, () => {}).finally(res);
      });
      const loadAll = async () => {
        // Opening frames in order (the intro plays through them), then every sixth, then the rest.
        const all = urls.map((_, i) => i).filter((i) => i >= from);
        const head = all.filter((i) => i <= rest);
        const tail = all.filter((i) => i > rest);
        if (rest > from) {
          await Promise.all(head.map(load));
          if (!live) return;
          play = gsap.to(state, { base: rest, duration: 1.9, delay: 0.25, ease: "power1.inOut", onUpdate: mix });
        }
        // Then whatever is nearest the current position, a sparse pass before the frames in between.
        const left = new Set(rest > from ? tail : all);
        const next = () => {
          let best = -1, cost = Infinity;
          for (const i of left) { const c = Math.abs(i - state.f) + (i % 6 && i !== urls.length - 1 ? urls.length : 0); if (c < cost) { cost = c; best = i; } }
          left.delete(best);
          return best;
        };
        await Promise.all(Array.from({ length: 6 }, async () => { while (left.size && live) await load(next()); }));
      };
      const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); void loadAll(); } }, { rootMargin: "100% 0px" });
      near.observe(el);
      const ro = new ResizeObserver(size);
      ro.observe(cv);
      size();
      const tween = gsap.to(state, { p: 1, ease: "none", onUpdate: mix, scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: 0.4 } });
      ScrollTrigger.refresh();
      return () => { live = false; near.disconnect(); ro.disconnect(); tween.scrollTrigger?.kill(); tween.kill(); play?.kill(); cv.style.opacity = "0"; };
    });
    return () => mm.revert();
  }, [key, from, intro]);

  const poster = posterId ?? SEQUENCES[sequence[0]].poster;
  return (
    <div ref={root} className={cn("relative", className)}>
      <div className="sticky top-0 h-[100svh] overflow-hidden bg-night">
        <div className="absolute inset-0"><Image src={still(poster)} alt={STILLS[poster]} fill sizes="100vw" {...(priority ? { priority } : { loading: "eager", fetchPriority: "low" })} className="object-cover" /></div>
        <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full opacity-0 transition-opacity duration-500" />
        <div aria-hidden className="absolute inset-0" style={{ background: shade }} />
      </div>
      <div className="relative -mt-[100svh]">{children}</div>
    </div>
  );
}
