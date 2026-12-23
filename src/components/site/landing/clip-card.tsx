"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { still, STILLS, type FilmClip } from "@/content/film";
import { cn } from "@/components/ui/cn";

/** A still that plays its clip while its card is hovered or focused, or while it is in view on touch screens. */
export function ClipPreview({ clip, sizes, className }: { clip: FilmClip; sizes: string; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = root.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover)").matches) {
      const io = new IntersectionObserver(([e]) => setOn(e.intersectionRatio > 0.65), { threshold: [0, 0.65, 1] });
      io.observe(el);
      return () => io.disconnect();
    }
    const card = el.closest("a") ?? el;
    const go = () => setOn(true), end = () => setOn(false);
    const ev: [string, () => void][] = [["pointerenter", go], ["pointerleave", end], ["focus", go], ["blur", end]];
    ev.forEach(([n, f]) => card.addEventListener(n, f));
    return () => ev.forEach(([n, f]) => card.removeEventListener(n, f));
  }, []);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (on) { v.currentTime = 0; void v.play().catch(() => {}); } else { v.pause(); setReady(false); }
  }, [on]);
  return (
    <span ref={root} className={cn("absolute inset-0 block", className)}>
      <Image src={still(clip.poster)} alt={STILLS[clip.poster]} fill sizes={sizes} className="object-cover transition-transform duration-[900ms] ease-[var(--ease-out)] group-hover:scale-[1.025]" />
      {on && <video ref={video} src={clip.src} muted loop playsInline preload="auto" aria-hidden onPlaying={() => setReady(true)} className={cn("absolute inset-0 size-full object-cover transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")} />}
    </span>
  );
}
