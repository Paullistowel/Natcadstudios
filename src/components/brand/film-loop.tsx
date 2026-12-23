"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { still, STILLS, type FilmClip, type StillId } from "@/content/film";
import { cn } from "@/components/ui/cn";

/** Monochrome still from the owner's film. */
export function Still({ id, className, sizes = "100vw", priority, colour = false }: { id: StillId; className?: string; sizes?: string; priority?: boolean; colour?: boolean }) {
  return <Image src={still(id)} alt={STILLS[id]} fill sizes={sizes} priority={priority} className={cn("object-cover", !colour && "mono-media", className)} />;
}

/**
 * Silent ambient loop. The source attaches only near the viewport, plays only while visible, and always sits on
 * its poster still, so it is complete without autoplay. Under reduced motion it stays on the poster until played.
 */
export function FilmLoop({ clip, className, sizes = "100vw", priority, controls = true, colour = false, mediaClassName, controlClassName, startAt = 0 }: { clip: FilmClip; className?: string; sizes?: string; priority?: boolean; controls?: boolean; colour?: boolean; /** Applied to poster and video alike, e.g. an object position or a blend mode. */ mediaClassName?: string; /** Position of the pause button. */ controlClassName?: string; /** Second to begin at, so the first frame matches the poster. */ startAt?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  /** null = follow autoplay policy; true/false = explicit user choice. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const near = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setSrc(clip.srcMobile && window.matchMedia("(max-width: 900px)").matches ? clip.srcMobile : clip.src);
        near.disconnect();
      }
    }, { rootMargin: "400px" });
    const seen = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 });
    near.observe(el);
    seen.observe(el);
    return () => { near.disconnect(); seen.disconnect(); };
  }, [clip]);

  const want = visible && (choice ?? !reduced);
  useEffect(() => {
    const v = video.current;
    if (!v || !src) return;
    if (want) v.play().catch(() => setPlaying(false));
    else v.pause();
  }, [want, src]);

  return (
    <div ref={wrap} className={cn("absolute inset-0", className)}>
      <Still id={clip.poster} sizes={sizes} priority={priority} colour={colour} className={mediaClassName} />
      {src && (
        <video
          ref={video}
          src={src}
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={clip.alt}
          onLoadedMetadata={(e) => { if (startAt) e.currentTarget.currentTime = startAt; }}
          onPlaying={() => { setReady(true); setPlaying(true); }}
          onPause={() => setPlaying(false)}
          className={cn("absolute inset-0 size-full object-cover transition-opacity duration-700", !colour && "mono-media", mediaClassName, ready ? "opacity-100" : "opacity-0")}
        />
      )}
      {controls && (
        <button
          type="button"
          onClick={() => setChoice(!playing)}
          aria-label={playing ? `Pause: ${clip.label}` : `Play: ${clip.label}`}
          className={cn("absolute z-20 grid size-11 place-items-center rounded-full bg-white text-ink transition-colors duration-200 hover:bg-ink hover:text-white", controlClassName ?? "bottom-4 right-4")}
        >
          {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4 translate-x-px" aria-hidden />}
        </button>
      )}
    </div>
  );
}
