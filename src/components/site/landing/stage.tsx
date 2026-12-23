"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";

/* One WebGL canvas on the page at a time: the stage that scrolled into view last holds the slot. */
let holder: string | null = null;
const listeners = new Set<() => void>();
const claim = (id: string | null) => {
  holder = id;
  listeners.forEach((l) => l());
};

let webgl: boolean | null = null;
function hasWebGL() {
  if (webgl === null) {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      webgl = !!gl;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

/**
 * Mounts live 3D over its still image while the stage is on screen, and releases the context when it leaves.
 * `children` gets `ready`, to call once the scene has something to show; until then, or without WebGL, the still stays.
 */
export function Stage({ still, children, className, label, onLive }: { still: React.ReactNode; children: (ready: () => void) => React.ReactNode; className?: string; label: string; onLive?: (live: boolean) => void }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  const cb = useRef(onLive);
  useEffect(() => { cb.current = onLive; });

  useEffect(() => {
    if (!hasWebGL()) return;
    const sync = () => setMounted(holder === id);
    listeners.add(sync);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) claim(id);
      else if (holder === id) claim(null);
    }, { threshold: 0.12 });
    io.observe(ref.current!);
    return () => {
      io.disconnect();
      listeners.delete(sync);
      if (holder === id) claim(null);
    };
  }, [id]);
  useEffect(() => { if (!mounted) setReady(false); }, [mounted]);
  useEffect(() => { cb.current?.(ready); }, [ready]);

  return (
    <div ref={ref} role="group" aria-label={label} className={cn("relative", className)}>
      <div className={cn("absolute inset-0 transition-opacity duration-500", ready && "opacity-0")} aria-hidden={ready}>{still}</div>
      {mounted && <div className={cn("absolute inset-0 transition-opacity duration-500", ready ? "opacity-100" : "opacity-0")}>{children(() => setReady(true))}</div>}
    </div>
  );
}
