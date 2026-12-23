"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/components/ui/cn";
import type { GlbProgress } from "./viewer/glb";
import type { ViewerLoadState } from "./viewer/viewer";

/**
 * Tiny external store for GLB load progress. The viewer writes to it on every stream chunk; only the
 * overlay subscribes, so the Studio shell (and the 3D scene) never re-render per chunk.
 */
export type ProgressStore = { get: () => GlbProgress | null; set: (p: GlbProgress | null) => void; subscribe: (fn: () => void) => () => void };

export function createProgressStore(): ProgressStore {
  let value: GlbProgress | null = null;
  const subs = new Set<() => void>();
  let lastPct = -1;
  return {
    get: () => value,
    set(p) {
      // Coalesce: emit on phase change or ≥1 % progress (or every 256 KB when the size is unknown).
      const pct = p?.total ? Math.floor((p.loaded / p.total) * 100) : p ? Math.floor(p.loaded / 262144) : -1;
      if (p && value && p.phase === value.phase && pct === lastPct) return;
      lastPct = pct;
      value = p;
      subs.forEach((fn) => fn());
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Covers the viewport while the model downloads and parses. The figure and the rule follow the real byte stream;
 * without a known size it shows the bytes received instead of a made-up percentage.
 */
export function ViewportLoading({ store, state }: { store: ProgressStore; state: ViewerLoadState["status"] }) {
  const p = useSyncExternalStore(store.subscribe, store.get, () => null);
  const loading = state === "loading";
  const [shown, setShown] = useState(loading);
  useEffect(() => {
    if (loading) return setShown(true);
    const t = setTimeout(() => setShown(false), 420);
    return () => clearTimeout(t);
  }, [loading]);
  if (!shown) return null;

  const done = !loading || p?.phase === "parse";
  const frac = done ? 1 : p?.total ? Math.min(1, p.loaded / p.total) : null;
  const label = done ? "Preparing" : p ? (p.total ? `${fmtBytes(p.loaded)} / ${fmtBytes(p.total)}` : `${fmtBytes(p.loaded)}`) : "Loading model";

  return (
    <div className={cn("absolute inset-0 z-[5] bg-studio-bg transition-opacity duration-[400ms] ease-[var(--ease-out)]", loading ? "opacity-100" : "opacity-0 pointer-events-none")}>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 w-[min(420px,70vw)]" role="status">
        <div className="flex items-baseline justify-between gap-4 text-studio-text">
          <p className="font-mono text-[12.5px] text-studio-mute">{label}</p>
          <p className="font-mono text-[12.5px]" aria-hidden>{frac == null ? "" : `${Math.round(frac * 100)}%`}</p>
        </div>
        <div className="mt-3 h-px bg-studio-line" aria-hidden>
          <div className="h-0.5 -mt-px rounded-full bg-studio-cyan origin-left transition-transform duration-200 ease-out" style={{ transform: `scaleX(${frac ?? 0})` }} />
        </div>
      </div>
    </div>
  );
}
