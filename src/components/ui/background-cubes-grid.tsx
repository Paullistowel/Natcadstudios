"use client";

/*
 * Background Cubes Grid — pattern from the 21st.dev community component of the same name, rebuilt on canvas
 * so it needs no animation dependency. An isometric field of cubes (tumbling-blocks tiling) that rise towards
 * the pointer; the cube directly under it takes the brand accent. A few cubes lift on their own so the field
 * is never completely still. Draws once and stops when reduced motion is requested, pauses off screen, and
 * listens on its parent so content placed above it stays clickable.
 */

import { useEffect, useRef } from "react";
import { cn } from "@/components/ui/cn";

type Tone = { base: string; top: string; left: string; right: string; line: string; lit: string };

const TONES: Record<"light" | "dark", Tone> = {
  light: { base: "#c9c7c1", top: "#efeee9", left: "#dcdbd6", right: "#d0cec8", line: "rgba(20,23,27,0.07)", lit: "#ffffff" },
  dark: { base: "#06090c", top: "#1a2129", left: "#121820", right: "#0d1218", line: "rgba(255,255,255,0.05)", lit: "#2a333d" },
};

function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
}

export function BackgroundCubesGrid({
  className,
  size = 34,
  tone = "light",
  accent = "#8a1626",
  reach = 3.2,
}: {
  className?: string;
  /** Cube edge length in CSS pixels. */
  size?: number;
  tone?: "light" | "dark";
  accent?: string;
  /** How many cubes away from the pointer still lift. */
  reach?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;

    const T = TONES[tone];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const w = size * Math.cos(Math.PI / 6);
    let cols = 0, rows = 0, W = 0, H = 0;
    let lift = new Float32Array(0), target = new Float32Array(0), hot = new Float32Array(0);
    let px = -1e4, py = -1e4, raf = 0, visible = false, last = 0, nextPulse = 0;

    const center = (c: number, r: number) => [c * 2 * w + (r % 2 ? w : 0), r * 1.5 * size] as const;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = host!.clientWidth; H = host!.clientHeight;
      canvas!.width = Math.round(W * dpr); canvas!.height = Math.round(H * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(W / (2 * w)) + 2; rows = Math.ceil(H / (1.5 * size)) + 2;
      lift = new Float32Array(cols * rows); target = new Float32Array(cols * rows); hot = new Float32Array(cols * rows);
      draw();
    }

    function hex(cx: number, cy: number) {
      ctx!.beginPath();
      ctx!.moveTo(cx, cy - size); ctx!.lineTo(cx + w, cy - size / 2); ctx!.lineTo(cx + w, cy + size / 2);
      ctx!.lineTo(cx, cy + size); ctx!.lineTo(cx - w, cy + size / 2); ctx!.lineTo(cx - w, cy - size / 2);
      ctx!.closePath();
    }

    function face(pts: number[], fill: string) {
      ctx!.beginPath(); ctx!.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx!.lineTo(pts[i], pts[i + 1]);
      ctx!.closePath(); ctx!.fillStyle = fill; ctx!.fill(); ctx!.stroke();
    }

    function draw() {
      ctx!.clearRect(0, 0, W, H);
      ctx!.lineWidth = 1; ctx!.strokeStyle = T.line; ctx!.lineJoin = "round";
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c, l = lift[i], h = hot[i];
          const [cx, cy0] = center(c, r);
          if (l > 0.01) { hex(cx, cy0); ctx!.fillStyle = T.base; ctx!.fill(); }
          const cy = cy0 - l * size * 0.42;
          const top = h > 0.01 ? mix(mix(T.top, T.lit, l), accent, h * 0.9) : mix(T.top, T.lit, l);
          face([cx, cy - size, cx + w, cy - size / 2, cx, cy, cx - w, cy - size / 2], top);
          face([cx, cy, cx + w, cy - size / 2, cx + w, cy + size / 2, cx, cy + size], h > 0.01 ? mix(T.right, accent, h * 0.55) : T.right);
          face([cx, cy, cx, cy + size, cx - w, cy + size / 2, cx - w, cy - size / 2], h > 0.01 ? mix(T.left, accent, h * 0.4) : T.left);
        }
      }
    }

    function aim(now: number) {
      target.fill(0);
      let best = -1, bestD = Infinity;
      const r0 = Math.max(0, Math.floor(py / (1.5 * size)) - 4), r1 = Math.min(rows, r0 + 9);
      const c0 = Math.max(0, Math.floor(px / (2 * w)) - 4), c1 = Math.min(cols, c0 + 9);
      for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
        const [cx, cy] = center(c, r);
        const d = Math.hypot(cx - px, cy - py) / (2 * w);
        if (d < reach) target[r * cols + c] = (1 - d / reach) ** 1.6;
        if (d < bestD) { bestD = d; best = r * cols + c; }
      }
      // Ambient: an occasional cube rises and settles on its own.
      if (now > nextPulse) { nextPulse = now + 700 + Math.random() * 900; lift[(Math.random() * lift.length) | 0] = 0.75; }
      return bestD < 0.6 ? best : -1;
    }

    function tick(now: number) {
      raf = 0;
      if (!visible) return;
      const dt = Math.min(64, now - (last || now)) / 16.7; last = now;
      const under = aim(now);
      const k = 1 - Math.pow(0.86, dt);
      for (let i = 0; i < lift.length; i++) {
        lift[i] += (Math.max(target[i], lift[i] * 0.985 ** dt - 0.004 * dt) - lift[i]) * (target[i] > lift[i] ? k : 1);
        if (lift[i] < 0.002) lift[i] = 0;
        hot[i] += ((i === under ? 1 : 0) - hot[i]) * k;
      }
      draw();
      raf = requestAnimationFrame(tick);
    }

    const start = () => { if (!still && visible && !raf) { last = 0; raf = requestAnimationFrame(tick); } };
    const onMove = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); px = e.clientX - b.left; py = e.clientY - b.top; start(); };
    const onLeave = () => { px = py = -1e4; };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else { cancelAnimationFrame(raf); raf = 0; } });
    io.observe(host);
    if (!still) { host.addEventListener("pointermove", onMove); host.addEventListener("pointerleave", onLeave); }
    resize();

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      host.removeEventListener("pointermove", onMove); host.removeEventListener("pointerleave", onLeave);
    };
  }, [size, tone, accent, reach]);

  return <canvas ref={ref} aria-hidden className={cn("pointer-events-none absolute inset-0 h-full w-full", className)} />;
}
