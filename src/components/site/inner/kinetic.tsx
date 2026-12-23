"use client";

import { useEffect, useRef } from "react";
import { useScene } from "./scene";

/** Calls `draw` with scene progress on every scroll update, writing straight to the DOM. */
function useDraw(draw: (p: number, root: SVGSVGElement) => void) {
  const ref = useRef<SVGSVGElement>(null);
  const scene = useScene();
  useEffect(() => {
    const run = () => ref.current && draw(scene?.value ?? 0.35, ref.current);
    run();
    scene?.listeners.add(run);
    return () => void scene?.listeners.delete(run);
  }, [scene, draw]);
  return ref;
}
const set = (r: SVGSVGElement, k: string, a: Record<string, string | number>) => r.querySelectorAll(`[data-k="${k}"]`).forEach((n) => Object.entries(a).forEach(([x, v]) => n.setAttribute(x, String(v))));

const W = 1600, L = 1360, X0 = 120, YB = 440, SCALE = 0.8;
/** A point load crossing a simply supported beam. M under the load is P·a·b/L, so the diagram is computed, not drawn. */
const beam = (p: number, r: SVGSVGElement) => {
  const a = L * (0.12 + 0.76 * p), b = L - a, m = (a * b) / L * SCALE, x = X0 + a;
  set(r, "load", { transform: `translate(${x} 0)` });
  set(r, "moment", { d: `M${X0} 660L${x} ${660 + m}L${X0 + L} 660Z` });
  set(r, "ord", { d: `M${x} 660V${660 + m}` });
  const defl = Array.from({ length: 41 }, (_, i) => {
    const xi = (i / 40) * L;
    const [bb, xx] = xi <= a ? [b, xi] : [a, L - xi];
    return `${X0 + xi} ${YB + ((bb * xx * (L * L - bb * bb - xx * xx)) / L ** 4) * 720}`;
  });
  set(r, "beam", { d: `M${defl.join("L")}` });
  const t = r.querySelector('[data-k="val"]');
  if (t) { t.textContent = `M = ${((a / L) * (b / L)).toFixed(3)} PL`; t.setAttribute("x", String(Math.min(x + 18, W - 290))); t.setAttribute("y", String(660 + m - 14)); }
};
export function MovingLoad() {
  const ref = useDraw(beam);
  return (
    <svg ref={ref} viewBox="0 0 1600 960" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Schematic: a point load crossing a simply supported beam, with its deflected shape and bending moment diagram" className="absolute inset-0 size-full fill-none stroke-current">
      <path data-k="moment" className="fill-[#1d5b82]" fillOpacity={0.24} strokeWidth={2.5} />
      <path data-k="ord" strokeWidth={1.5} strokeDasharray="5 7" />
      <path d={`M${X0} 660H${X0 + L}`} strokeWidth={1.5} />
      <path data-k="beam" strokeWidth={24} />
      <path d={`M${X0} 454l-26 44h52zM${X0 - 46} 498h92M${X0 + L} 454l-26 44h52zM${X0 + L - 46} 516h92`} strokeWidth={2} />
      <circle cx={X0 + L - 14} cy={507} r="8" strokeWidth={2} /><circle cx={X0 + L + 14} cy={507} r="8" strokeWidth={2} />
      <g data-k="load"><path d="M0 270V412M-14 386L0 416L14 386" strokeWidth={5} className="stroke-[#8a1626]" /><text x="20" y="296" fontSize="26" className="fill-[#8a1626] stroke-none font-mono">P</text></g>
      <text data-k="val" fontSize="24" className="fill-current stroke-none font-mono" />
    </svg>
  );
}

const N = 7, ARM = 330;
/** Scissor linkage: each stage is cos θ long and sin θ high, for arm angle θ. Scroll closes, then extends it. */
const scissor = (p: number, r: SVGSVGElement) => {
  const deg = 64 - 46 * p, t = (deg * Math.PI) / 180, w = ARM * Math.cos(t), h = ARM * Math.sin(t), y = 560;
  for (let i = 0; i < N; i++) {
    const a = 60 + i * w;
    set(r, `u${i}`, { d: `M${a} ${y + h / 2}L${a + w} ${y - h / 2}` });
    set(r, `d${i}`, { d: `M${a} ${y - h / 2}L${a + w} ${y + h / 2}` });
    set(r, `c${i}`, { cx: a + w / 2, cy: y });
  }
  for (let i = 0; i <= N; i++) { set(r, `t${i}`, { cx: 60 + i * w, cy: y - h / 2 }); set(r, `b${i}`, { cx: 60 + i * w, cy: y + h / 2 }); }
  const v = r.querySelector('[data-k="deg"]');
  if (v) v.textContent = `θ ${deg.toFixed(0)}°   reach ${(N * Math.cos(t)).toFixed(2)} × arm`;
};
export function ScissorDrive() {
  const ref = useDraw(scissor);
  return (
    <svg ref={ref} viewBox="0 0 1600 960" preserveAspectRatio="xMinYMid slice" role="img" aria-label="Schematic: a seven-stage scissor linkage extending as the arm angle closes" className="absolute inset-0 size-full fill-none">
      {Array.from({ length: N }, (_, i) => <path key={`u${i}`} data-k={`u${i}`} strokeWidth={34} strokeLinecap="round" className="stroke-[#4d7894]" />)}
      {Array.from({ length: N }, (_, i) => <path key={`d${i}`} data-k={`d${i}`} strokeWidth={34} strokeLinecap="round" className="stroke-[#c9dae5]" />)}
      {["c", "t", "b"].flatMap((k) => Array.from({ length: k === "c" ? N : N + 1 }, (_, i) => <circle key={k + i} data-k={k + i} r="9" className="fill-[#0a1118]" />))}
      <text data-k="deg" x="60" y="880" fontSize="24" className="fill-[#c9dae5] font-mono max-lg:hidden" />
    </svg>
  );
}

const cam = (p: number, r: SVGSVGElement) => set(r, "cam", { transform: `translate(0 ${-1720 + 1720 * p})` });
/** Climb a 42U rack from the floor to the top as the page scrolls. */
export function RackClimb() {
  const ref = useDraw(cam);
  const U = 64;
  const kind = (u: number) => (u >= 39 ? "patch" : u === 38 || u === 34 || u === 30 ? "tidy" : u >= 31 ? "switch" : u >= 12 ? (u % 2 ? "none" : "server") : u >= 9 ? "none" : u >= 7 ? (u === 7 ? "fan" : "none") : u % 3 === 1 ? "ups" : "none");
  return (
    <svg ref={ref} viewBox="-190 0 1730 1000" preserveAspectRatio="xMidYMin slice" role="img" aria-label="Schematic: front elevation of a 42U rack, from floor to top" className="absolute inset-0 size-full fill-none stroke-[#c9dae5]" strokeWidth={1.6}>
      <g data-k="cam">
        <path d={`M560 20V${40 + 42 * U}M620 20V${40 + 42 * U}M1440 20V${40 + 42 * U}M1500 20V${40 + 42 * U}M560 20H1500M560 ${40 + 42 * U}H1500`} strokeWidth={3} />
        {Array.from({ length: 42 }, (_, i) => 42 - i).map((u) => {
          const y = 30 + (42 - u) * U, k = kind(u);
          return (
            <g key={u}>
              <text x="520" y={y + 40} textAnchor="end" fontSize="20" className="fill-[#9db0bf] stroke-none font-mono">{u}</text>
              {[14, 32, 50].map((d) => <path key={d} d={`M584 ${y + d}h12M1464 ${y + d}h12`} />)}
              {k !== "none" && k !== "fan" && k !== "ups" && <rect x="626" y={y + 3} width="808" height={(k === "server" ? 2 : 1) * U - 6} className={k === "server" ? "fill-[#16202a]" : k === "switch" ? "fill-[#1d5b82]" : "fill-[#121c26]"} />}
              {(k === "patch" || k === "switch") && Array.from({ length: 24 }, (_, i) => <rect key={i} x={650 + i * 32} y={y + 20} width="20" height="22" className="fill-[#0a1118]" />)}
              {k === "tidy" && Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${690 + i * 134} ${y + 14}v36h50v-36`} />)}
              {k === "server" && Array.from({ length: 8 }, (_, i) => <rect key={i} x={650 + i * 74} y={y + 20} width="62" height="88" className="fill-[#0a1118]" />)}
              {k === "fan" && Array.from({ length: 5 }, (_, i) => <g key={i}><circle cx={706 + i * 162} cy={y} r="54" className="fill-[#121c26]" /><circle cx={706 + i * 162} cy={y} r="14" /><path d={`M${652 + i * 162} ${y}h108M${706 + i * 162} ${y - 54}v108`} /></g>)}
              {k === "ups" && <><rect x="626" y={y - U * 2 + 3} width="808" height={U * 3 - 6} className="fill-[#16202a]" /><path d={`M670 ${y - 80}h460M670 ${y - 50}h460M670 ${y - 20}h460`} /></>}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
