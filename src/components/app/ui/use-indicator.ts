"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

export type IndicatorRect = { x: number; y: number; w: number; h: number; /** false for the first placement (no slide-in from 0,0) */ animate: boolean };

/**
 * Layout-measured sliding indicator (active bar / underline / pill).
 *
 * The container's descendant carrying `data-active="true"` is measured relative to the container
 * (scroll-aware) whenever `activeKey` changes, the container resizes, or web fonts finish loading.
 * Only the indicator's transform/size change, so the slide is a compositor-friendly 150–300 ms
 * CSS transition and nothing else re-renders. Returns null when nothing is active.
 */
export function useIndicator<T extends HTMLElement>(activeKey: string | number | null | undefined) {
  const ref = useRef<T>(null);
  const [rect, setRect] = useState<IndicatorRect | null>(null);

  const measure = useCallback((animate: boolean) => {
    const c = ref.current;
    if (!c) return;
    const el = c.querySelector<HTMLElement>('[data-active="true"]');
    if (!el) {
      setRect(null);
      return;
    }
    const cr = c.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const next = { x: er.left - cr.left + c.scrollLeft, y: er.top - cr.top + c.scrollTop, w: er.width, h: er.height };
    setRect((prev) => {
      if (prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h) return prev;
      return { ...next, animate: animate && prev !== null };
    });
  }, []);

  useLayoutEffect(() => {
    measure(true);
  }, [activeKey, measure]);

  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || typeof ResizeObserver === "undefined") return;
    // Resizes (window, collapse, font swap) re-place the indicator without a slide.
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(c);
    let alive = true;
    document.fonts?.ready.then(() => alive && measure(false)).catch(() => undefined);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [measure]);

  return { ref, rect, remeasure: measure };
}

/** Inline style for an absolutely positioned indicator element. */
export function indicatorStyle(rect: IndicatorRect | null, axis: "x" | "y" | "both" = "both"): React.CSSProperties {
  if (!rect) return { opacity: 0 };
  const style: React.CSSProperties = {
    transform: `translate3d(${axis === "y" ? 0 : rect.x}px, ${axis === "x" ? 0 : rect.y}px, 0)`,
    transitionProperty: rect.animate ? "transform, width, height, opacity" : "opacity",
  };
  if (axis !== "y") style.width = rect.w;
  if (axis !== "x") style.height = rect.h;
  return style;
}
