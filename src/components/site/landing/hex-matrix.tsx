"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { REEL, still, STILLS } from "@/content/film";
import { model, render } from "@/content/models";
import { gsap, prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/components/ui/cn";

/*
 * Hexagonal matrix: a pointy-top lattice (circumradius R) laid over the hero, computed from the hero's measured size so
 * it is exact at every width. The centre cluster of 19 cells is one seamless window onto the showreel, outlined by a
 * bright bevel. Ring 3 carries six machined parts from our own models, rendered on the same dark as the canvas so they
 * float in their cells, with graphite plates and softly lit cells between them; further out only hairlines remain.
 * A reel bar under the matrix plays, pauses and jumps between the projects in the film.
 */

const SQ3 = Math.sqrt(3);
type Role = "video" | "image" | "plate" | "metal" | "lit" | "line";
type Cell = { q: number; r: number; x: number; y: number; d: number; role: Role; img?: Pic };
type Pic = { src: string; alt: string; label: string; href: string };

const part = (slug: string, href: string): Pic => ({ src: render(slug, "dark", 800), alt: `${model(slug).name}, CAD render`, label: model(slug).name, href });
const PICS: Pic[] = [
  part("main-gearbox", "/work/main-transmission"),
  part("turbofan-fan-module", "/work/turbofan-propulsion-pod"),
  part("swashplate-rotating-ring", "/work/main-rotor-system"),
  part("hp-compressor-rotor", "/work/turbofan-propulsion-pod"),
  part("tail-rotor", "/work/fan-in-fin-tail"),
  part("planet-carrier", "/work/main-transmission"),
  part("lp-turbine-wheel", "/work/turbofan-propulsion-pod"),
  part("tail-gearbox", "/work/fan-in-fin-tail"),
];

const hash = (q: number, r: number) => (((q * 73856093) ^ (r * 19349663)) >>> 0) % 997;
const corner = (x: number, y: number, k: number, i: number) => { const a = (Math.PI / 180) * (60 * i - 90); return [x + k * Math.cos(a), y + k * Math.sin(a)] as const; };
const corners = (x: number, y: number, k: number) => Array.from({ length: 6 }, (_, i) => corner(x, y, k, i).map((v) => v.toFixed(1)).join(",")).join(" ");
// Axial neighbour across each edge i (edge i runs from corner i to corner i+1 of a pointy-top cell).
const EDGE_NB = [[1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1]] as const;
// Ring 3 is walked in order; these positions (of 18) hold parts, evenly spaced around the window.
const RING3_PARTS = new Set([1, 4, 7, 10, 13, 16]);

type Layout = { W: number; H: number; R: number; cx: number; cy: number; textRight: number; stacked: boolean };

const ang = (c: { q: number; r: number }) => (Math.atan2(1.5 * c.r, SQ3 * (c.q + c.r / 2)) + Math.PI * 2.5) % (Math.PI * 2);

function plan({ W, H, R, cx, cy, textRight, stacked }: Layout): Cell[] {
  const cells: Cell[] = [];
  const rows = Math.ceil(H / (1.5 * R)) + 3;
  const cols = Math.ceil(W / (SQ3 * R)) + 3;
  const r0 = -Math.ceil(cy / (1.5 * R)) - 1;
  let pic = 0;
  const bottomBand = H - R * (stacked ? 1.9 : 1.6);
  for (let r = r0; r < r0 + rows; r++) {
    const qStart = -Math.ceil((cx + (r * SQ3 * R) / 2) / (SQ3 * R)) - 1;
    for (let q = qStart; q < qStart + cols; q++) {
      const x = cx + R * SQ3 * (q + r / 2), y = cy + R * 1.5 * r;
      if (x < -R || x > W + R || y < -R || y > H + R) continue;
      const d = (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
      const h = hash(q, r);
      const quiet = (!stacked && x < textRight + R * 0.4) || y > bottomBand || y < (stacked ? R * 0.6 : 96 + R * 0.4);
      let role: Role = "line";
      if (d <= 2) role = "video";
      else if (d === 3) role = quiet ? "line" : h % 3 === 0 ? "lit" : "plate";
      else if (d === 4) role = quiet ? "line" : h % 4 === 0 ? "metal" : h % 7 === 1 ? "lit" : h % 3 === 0 ? "plate" : "line";
      else if (d === 5) role = quiet ? "line" : h % 9 === 0 ? "plate" : h % 17 === 2 ? "lit" : "line";
      else if (!quiet && h % 31 === 0) role = "plate";
      cells.push({ q, r, x, y, d, role });
    }
  }
  // Ring 3 in clockwise order from the top; every third visible cell holds a part.
  const ring = cells.filter((c) => c.d === 3).sort((a, b) => ang(a) - ang(b));
  ring.forEach((c, i) => { if (RING3_PARTS.has(i) && c.role !== "line") { c.role = "image"; c.img = PICS[pic++ % PICS.length]; } });
  return cells;
}

function measure(el: HTMLElement): Layout {
  const W = el.clientWidth, H = el.clientHeight;
  if (W < 1024) {
    const R = Math.max(28, Math.min(54, W / (6.2 * SQ3)));
    return { W, H, R, cx: W / 2, cy: H * 0.47, textRight: 0, stacked: true };
  }
  const R = Math.max(50, Math.min(84, Math.min(W * 0.043, H * 0.088)));
  return { W, H, R, cx: W * 0.68, cy: H * 0.5, textRight: W * 0.45, stacked: false };
}

/** Picks the original 4K file for large HEVC-capable screens, 1080p otherwise, and a small file for phones. */
function source(v: HTMLVideoElement) {
  const px = window.innerWidth * Math.min(window.devicePixelRatio, 2);
  const save = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (window.innerWidth < 768 || save) return REEL.small;
  return px > 2300 && v.canPlayType('video/mp4; codecs="hvc1.1.6.L153.B0"') === "probably" ? REEL.uhd : REEL.hd;
}

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function HexMatrix({ className }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const lens = useRef<SVGCircleElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const [lay, setLay] = useState<Layout | null>(null);
  const [shot, setShot] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const userPaused = useRef(false);

  useEffect(() => {
    const el = root.current!;
    const ro = new ResizeObserver(() => setLay((p) => { const n = measure(el); return p && Math.abs(p.W - n.W) < 2 && Math.abs(p.H - n.H) < 2 ? p : n; }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cells = useMemo(() => (lay ? plan(lay) : []), [lay]);
  const film = useMemo(() => cells.filter((c) => c.role === "video"), [cells]);
  const gap = lay ? lay.R * 0.06 : 0;
  const k = lay ? lay.R - gap : 0;
  const lines = useMemo(() => cells.filter((c) => c.role !== "video").map((c) => `M${corners(c.x, c.y, k).split(" ").join("L")}Z`).join(""), [cells, k]);
  const box = useMemo(() => {
    if (!film.length || !lay) return null;
    const xs = film.map((c) => c.x), ys = film.map((c) => c.y);
    const l = Math.min(...xs) - lay.R, t = Math.min(...ys) - lay.R;
    return { l, t, w: Math.max(...xs) + lay.R - l, h: Math.max(...ys) + lay.R - t };
  }, [film, lay]);
  // Window geometry, relative to its box: inner cell lines, and the outline made of edges with no film neighbour.
  const win = useMemo(() => {
    if (!box || !lay) return null;
    const inFilm = new Set(film.map((c) => `${c.q},${c.r}`));
    let inner = "", outer = "";
    for (const c of film) {
      const x = c.x - box.l, y = c.y - box.t;
      for (let i = 0; i < 6; i++) {
        const [a, b] = [corner(x, y, lay.R, i), corner(x, y, lay.R, (i + 1) % 6)];
        const seg = `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}`;
        if (inFilm.has(`${c.q + EDGE_NB[i][0]},${c.r + EDGE_NB[i][1]}`)) inner += seg; else outer += seg;
      }
    }
    return { inner, outer, clip: film.map((c) => ({ id: `${c.q},${c.r}`, d: c.d, o: `${(c.x - box.l).toFixed(1)} ${(c.y - box.t).toFixed(1)}`, pts: corners(c.x - box.l, c.y - box.t, lay.R + 0.6) })) };
  }, [box, film, lay]);

  // Film: source, play while visible, shot label and progress.
  useEffect(() => {
    const v = video.current;
    if (!v || !box) return;
    if (!v.src) {
      userPaused.current = prefersReducedMotion();
      v.src = source(v);
      v.addEventListener("error", () => { if (!v.src.endsWith(REEL.hd)) { v.src = REEL.hd; if (!userPaused.current) void v.play().catch(() => {}); } });
    }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !userPaused.current) void v.play().catch(() => {}); else v.pause(); }, { threshold: 0.15 });
    io.observe(root.current!);
    const onTime = () => {
      const t = v.currentTime, len = v.duration || REEL.seconds;
      let i = REEL.shots.length - 1; while (i > 0 && t < REEL.shots[i].at) i--;
      setShot(t > 56.3 ? 0 : i);
      if (fill.current) fill.current.style.transform = `scaleX(${Math.min(1, t / len)})`;
      if (clock.current) clock.current.textContent = time(t);
    };
    const on = () => { setPlaying(true); setReady(true); }, off = () => setPlaying(false);
    v.addEventListener("timeupdate", onTime); v.addEventListener("playing", on); v.addEventListener("pause", off);
    return () => { io.disconnect(); v.removeEventListener("timeupdate", onTime); v.removeEventListener("playing", on); v.removeEventListener("pause", off); };
  }, [box]);

  // Entrance, cursor light, depth and scroll drift.
  useEffect(() => {
    const el = root.current, pl = plane.current;
    if (!el || !pl || !lay || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo("[data-hx-lines]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2.4, ease: "power2.inOut" }, 0);
      gsap.utils.toArray<SVGPolygonElement>("[data-hx-film]").forEach((p) => {
        tl.fromTo(p, { scale: 0, transformOrigin: "50% 50%" }, { scale: 1, duration: 1.1, ease: "expo.out", clearProps: "transform" }, 0.2 + Number(p.dataset.d) * 0.17 + (Number(p.dataset.i) % 6) * 0.02);
      });
      tl.fromTo("[data-hx-outline]", { strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: 0, opacity: 1, duration: 1.8, ease: "power2.inOut" }, 0.55);
      gsap.utils.toArray<HTMLElement>("[data-hx-cell]").forEach((c) => {
        const d = Number(c.dataset.d), h = Number(c.dataset.h);
        tl.fromTo(c, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 1, clearProps: "transform" }, 0.7 + (d - 3) * 0.14 + (h % 10) * 0.015);
      });
      tl.fromTo("[data-hx-hud]", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.1 }, 1.4);
    }, el);
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const rx = gsap.quickTo(pl, "rotationX", { duration: 1.4, ease: "power3.out" });
    const ry = gsap.quickTo(pl, "rotationY", { duration: 1.4, ease: "power3.out" });
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
      rx(-y * 4); ry(x * 5);
      if (lens.current) gsap.to(lens.current, { attr: { cx: e.clientX - b.left, cy: e.clientY - b.top }, duration: 0.5, ease: "power3.out", overwrite: true });
    };
    const leave = () => { rx(0); ry(0); };
    if (fine) { el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave); }
    const drift = gsap.to(pl, { yPercent: -6, ease: "none", scrollTrigger: { trigger: el, start: "top top", end: "bottom top", scrub: true } });
    return () => { ctx.revert(); el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); drift.scrollTrigger?.kill(); drift.kill(); gsap.set(pl, { clearProps: "transform" }); };
  }, [lay, cells.length]);

  const toggle = () => { const v = video.current!; userPaused.current = !v.paused; if (v.paused) void v.play().catch(() => {}); else v.pause(); };
  const seek = (at: number) => { const v = video.current!; v.currentTime = at + 0.05; userPaused.current = false; void v.play().catch(() => {}); };
  const s0 = REEL.shots[shot];

  return (
    <div ref={root} className={cn("hx relative overflow-hidden", className)} style={lay ? ({ "--cx": `${lay.cx}px`, "--cy": `${lay.cy}px` } as React.CSSProperties) : undefined}>
      <div ref={plane} className="hx-plane absolute inset-0">
        {lay && (
          <>
            <svg aria-hidden width={lay.W} height={lay.H} className="absolute inset-0">
              <defs>
                <radialGradient id="hx-lens-g"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
                <mask id="hx-lens"><circle ref={lens} cx={lay.cx} cy={lay.cy} r={lay.R * 4} fill="url(#hx-lens-g)" /></mask>
              </defs>
              <path data-hx-lines d={lines} pathLength={1} strokeDasharray="1" fill="none" stroke="rgb(200 214 226 / 0.1)" strokeWidth="1" />
              <path d={lines} fill="none" stroke="rgb(230 238 245 / 0.55)" strokeWidth="1" mask="url(#hx-lens)" />
            </svg>

            {cells.filter((c) => c.role !== "line" && c.role !== "video").map((c) => {
              const style = { left: c.x - k * SQ3 / 2, top: c.y - k, width: k * SQ3, height: k * 2 } as React.CSSProperties;
              const common = { "data-hx-cell": "", "data-d": c.d, "data-h": hash(c.q, c.r), style };
              if (c.role === "image" && c.img) {
                const p = c.img;
                return (
                  <Link key={`${c.q},${c.r}`} href={p.href} aria-label={`${p.label}: view project`} {...common} className="hx-cell hx-img group">
                    <Image src={p.src} alt={p.alt} fill sizes="200px" className="object-cover" />
                    <span className="hx-label">{p.label}</span>
                  </Link>
                );
              }
              return <span key={`${c.q},${c.r}`} aria-hidden {...common} className={cn("hx-cell", `hx-${c.role}`)} style={{ ...style, animationDelay: `${(hash(c.q, c.r) % 40) / 10}s` }} />;
            })}

            {box && win && (
              <div className="absolute" style={{ left: box.l, top: box.t, width: box.w, height: box.h }}>
                <svg aria-hidden className="absolute size-0"><defs>
                  <clipPath id="hx-flower">{win.clip.map((c, i) => <polygon key={c.id} data-hx-film data-d={c.d} data-i={i} data-o={c.o} points={c.pts} />)}</clipPath>
                  <linearGradient id="hx-bevel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.95" /><stop offset="0.45" stopColor="#c9d3dc" stopOpacity="0.35" /><stop offset="0.7" stopColor="#fff" stopOpacity="0.8" /><stop offset="1" stopColor="#9aa6b1" stopOpacity="0.3" /></linearGradient>
                </defs></svg>
                <div className="hx-film absolute inset-0 bg-[#0c1115]" style={{ clipPath: "url(#hx-flower)" }}>
                  <Image src={still(REEL.poster)} alt={STILLS[REEL.poster]} fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
                  <video ref={video} muted loop playsInline preload="auto" aria-label="Showreel of our CAD and product design work" className={cn("absolute inset-0 size-full object-cover transition-opacity duration-1000", ready ? "opacity-100" : "opacity-0")} />
                  <div aria-hidden className="hx-grade absolute inset-0" />
                </div>
                <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                  <path d={win.inner} fill="none" stroke="rgb(255 255 255 / 0.09)" strokeWidth="1" />
                  <path data-hx-outline d={win.outer} pathLength={1} strokeDasharray="1" fill="none" stroke="url(#hx-bevel)" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
              </div>
            )}
          </>
        )}
      </div>

      {box && lay && (
        <div data-hx-hud className="hx-reel absolute z-10 flex items-center gap-4" style={lay.stacked ? { left: 20, right: 20, bottom: 16 } : { left: lay.textRight + lay.R * 0.6, right: "clamp(24px,2.6vw,48px)", bottom: "clamp(20px,3.2vh,36px)" }}>
          <button type="button" onClick={toggle} aria-label={playing ? "Pause the film" : "Play the film"} className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-[#14171b] transition-transform duration-200 hover:scale-105">
            {playing ? <Pause className="size-4 fill-current" aria-hidden /> : <Play className="size-4 translate-x-px fill-current" aria-hidden />}
          </button>
          <span className="hidden shrink-0 font-mono text-[12px] text-white/55 sm:block">{String(shot + 1).padStart(2, "0")}/{String(REEL.shots.length).padStart(2, "0")}</span>
          <Link href={s0.href} className="w-[9.5rem] shrink-0 truncate text-[14px] font-medium text-white underline-offset-[5px] hover:underline" aria-live="polite">{s0.name}</Link>
          <div className="relative flex h-8 min-w-0 flex-1 items-center">
            <span className="absolute inset-x-0 h-px bg-white/20" />
            <span ref={fill} className="absolute inset-x-0 h-px origin-left scale-x-0 bg-white" />
            {REEL.shots.map((s, i) => (
              <button key={s.name} type="button" onClick={() => seek(s.at)} aria-label={`Jump to ${s.name}`} title={s.name} className="group absolute -ml-3 grid size-6 place-items-center" style={{ left: `${(s.at / REEL.seconds) * 100}%` }}>
                <span className={cn("h-2.5 w-px transition-colors duration-200", i === shot ? "bg-white" : "bg-white/40 group-hover:bg-white")} />
              </button>
            ))}
          </div>
          <span className="hidden shrink-0 font-mono text-[12px] text-white/55 sm:block"><span ref={clock}>0:00</span> / {time(REEL.seconds)}</span>
        </div>
      )}
    </div>
  );
}
