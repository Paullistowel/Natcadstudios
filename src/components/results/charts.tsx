"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Hand-written SVG charts for the Results Centre. Every value plotted here is passed in from
 * `simulation_results` rows of SUCCEEDED jobs — the charts never interpolate, smooth or invent data.
 * Missing values are skipped (and said so), and 0–1 points render an explanatory empty state.
 */

// One ink. Studies are told apart by tone, marker shape and a label at the end of the line, never by hue alone.
const SERIES = ["var(--s-cyan)", "var(--s-text)", "#5f8fae", "var(--s-metal)"];
const DASH = [undefined, "6 4", "2 4", undefined];
const OTHER = "var(--s-metal)";
const SURFACE = "var(--s-panel)";
const GRID = "var(--s-line)";
const TEXT = "var(--s-text)";
const MUTE = "var(--s-mute)";

function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceStep(span: number, target: number) {
  const raw = span / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

function niceDomain(min: number, max: number, ticks = 4): { lo: number; hi: number; ticks: number[] } {
  let lo = Math.min(0, min);
  let hi = Math.max(0, max);
  if (hi === lo) hi = lo + 1;
  const step = niceStep(hi - lo, ticks);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step * 1e-6; v += step) out.push(Number(v.toPrecision(12)));
  return { lo, hi, ticks: out };
}

export function fmtAxis(v: number): string {
  const a = Math.abs(v);
  if (a === 0) return "0";
  if (a >= 1e6 || a < 1e-3) return v.toExponential(1);
  if (a >= 1000) return `${(v / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })}k`;
  return v.toLocaleString("en-GB", { maximumSignificantDigits: 3 });
}

function fmtVal(v: number): string {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) return v.toExponential(3);
  return v.toLocaleString("en-GB", { maximumSignificantDigits: 4 });
}

type Tip = { x: number; y: number; value: string; lines: string[] } | null;

function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 min-w-[140px] max-w-[260px] rounded-[12px] bg-night px-3 py-2 text-[12.5px]"
      style={{ left: tip.x, top: tip.y, transform: "translate(-50%, calc(-100% - 10px))" }}
    >
      <div className="font-mono font-medium tabular-nums text-white">{tip.value}</div>
      {tip.lines.map((l, i) => (
        <div key={i} className="mt-0.5 break-words text-night-mute">
          {l}
        </div>
      ))}
    </div>
  );
}

// ── (a) Metric by revision ────────────────────────────────────────────────

export type MetricPoint = {
  /** Unique job id. */
  jobId: string;
  /** Revision number of the model the job solved. */
  revision: number;
  /** Series identity (study id) and display name. */
  seriesId: string;
  seriesName: string;
  modelName: string;
  finishedAt: string | null;
  value: number | null;
};

export function MetricByRevisionChart({
  title,
  metricLabel,
  unit,
  points,
  note,
}: {
  title: string;
  metricLabel: string;
  unit: string;
  /** Already ordered (revision, then finish time). */
  points: MetricPoint[];
  note?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const [tip, setTip] = useState<Tip>(null);
  const [active, setActive] = useState<string | null>(null);

  const valid = points.filter((p): p is MetricPoint & { value: number } => p.value != null && Number.isFinite(p.value));
  const skipped = points.length - valid.length;

  const seriesOrder: string[] = [];
  for (const p of valid) if (!seriesOrder.includes(p.seriesId)) seriesOrder.push(p.seriesId);
  const colorOf = (sid: string) => {
    const i = seriesOrder.indexOf(sid);
    return i >= 0 && i < SERIES.length ? SERIES[i] : OTHER;
  };
  const seriesName = (sid: string) => valid.find((p) => p.seriesId === sid)?.seriesName ?? sid;
  const hasOther = seriesOrder.length > SERIES.length;

  const head = (
    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
      <h3 className="text-[13.5px] font-medium">{title}</h3>
      <span className="font-mono text-[12.5px] text-studio-mute">{unit}</span>
    </div>
  );

  if (valid.length < 2) {
    return (
      <figure className="min-w-0">
        {head}
        <p className="border-t border-studio-line py-4 text-[13.5px] text-studio-mute">
          {valid.length === 0 ? "Not reported by any solved job." : <><span className="font-mono text-studio-text">{fmtVal(valid[0].value)} {unit}</span> at R{valid[0].revision}. Comparison needs two solved jobs.</>}
          {skipped > 0 && ` ${skipped} job(s) did not report this metric.`}
        </p>
      </figure>
    );
  }

  const H = 230;
  const multi = seriesOrder.length > 1;
  const m = { t: 18, r: multi ? Math.min(150, width * 0.3) : 16, b: 28, l: 46 };
  const iw = width - m.l - m.r;
  const ih = H - m.t - m.b;
  const vals = valid.map((p) => p.value);
  const dom = niceDomain(Math.min(...vals), Math.max(...vals));
  const n = valid.length;
  const xAt = (i: number) => m.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw * 0.92 + iw * 0.04);
  const yAt = (v: number) => m.t + ih - ((v - dom.lo) / (dom.hi - dom.lo)) * ih;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 56))));
  const maxIdx = vals.indexOf(Math.max(...vals));

  const lines = seriesOrder.map((sid) => {
    const pts = valid.map((p, i) => ({ p, i })).filter(({ p }) => p.seriesId === sid);
    return { sid, d: pts.map(({ p, i }, k) => `${k ? "L" : "M"}${xAt(i).toFixed(1)},${yAt(p.value).toFixed(1)}`).join(" "), count: pts.length };
  });

  const show = (i: number) => {
    const p = valid[i];
    setActive(p.jobId);
    setTip({
      x: xAt(i),
      y: yAt(p.value),
      value: `${fmtVal(p.value)} ${unit}`,
      lines: [`${p.seriesName} · rev ${p.revision}`, p.modelName, `job ${p.jobId.slice(0, 10)}`],
    });
  };
  const hide = () => {
    setActive(null);
    setTip(null);
  };

  return (
    <figure className="min-w-0">
      {head}
      <div ref={ref} className="relative w-full" onPointerLeave={hide}>
        <svg width={width} height={H} role="img" aria-label={`${title}: ${n} solved jobs, ${metricLabel} in ${unit}. Values are listed in the comparison table.`} className="block overflow-visible">
          {dom.ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={width - m.r} y1={yAt(t)} y2={yAt(t)} stroke={GRID} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={m.l - 8} y={yAt(t)} dy="0.32em" textAnchor="end" fill={MUTE} fontSize={12} className="font-mono tabular-nums">
                {fmtAxis(t)}
              </text>
            </g>
          ))}
          {valid.map((p, i) =>
            i % labelEvery === 0 || i === n - 1 ? (
              <text key={p.jobId} x={xAt(i)} y={H - m.b + 16} textAnchor="middle" fill={MUTE} fontSize={12} className="font-mono">
                R{p.revision}
              </text>
            ) : null,
          )}
          {lines.map((l) =>
            l.count > 1 ? <path key={l.sid} d={l.d} fill="none" stroke={colorOf(l.sid)} strokeWidth={2} strokeDasharray={DASH[seriesOrder.indexOf(l.sid)]} strokeLinejoin="round" strokeLinecap="round" /> : null,
          )}
          {multi && seriesOrder.map((sid) => {
            const i = valid.findLastIndex((p) => p.seriesId === sid);
            const name = seriesName(sid);
            return <text key={sid} x={xAt(i) + 10} y={yAt(valid[i].value)} dy="0.32em" fill={TEXT} fontSize={12}>{name.length > 20 ? `${name.slice(0, 19)}…` : name}</text>;
          })}
          {valid.map((p, i) => (
            <circle key={p.jobId} cx={xAt(i)} cy={yAt(p.value)} r={active === p.jobId ? 5.5 : 4} fill={colorOf(p.seriesId)} stroke={SURFACE} strokeWidth={2} />
          ))}
          <text x={xAt(maxIdx)} y={yAt(vals[maxIdx]) - 10} textAnchor="middle" fill={TEXT} fontSize={12} className="font-mono tabular-nums">
            {fmtVal(vals[maxIdx])}
          </text>
          {valid.map((p, i) => (
            <circle
              key={`hit-${p.jobId}`}
              cx={xAt(i)}
              cy={yAt(p.value)}
              r={12}
              fill="transparent"
              tabIndex={0}
              role="button"
              aria-label={`${p.seriesName}, revision ${p.revision}: ${fmtVal(p.value)} ${unit}`}
              onPointerEnter={() => show(i)}
              onFocus={() => show(i)}
              onBlur={hide}
              className="cursor-default outline-none focus-visible:stroke-studio-cyan"
              strokeWidth={1}
            />
          ))}
        </svg>
        <Tooltip tip={tip} />
      </div>
      {(hasOther || skipped > 0) && (
        <figcaption className="mt-2 text-[12.5px] text-studio-mute">
          {hasOther && "Studies after the fourth share one tone. "}
          {skipped > 0 && `${skipped} job(s) did not report this metric.`}
        </figcaption>
      )}
      {note && <p className="mt-1.5 text-[12.5px] text-studio-mute">{note}</p>}
    </figure>
  );
}

// ── (b) Criteria margins ──────────────────────────────────────────────────

export type MarginRow = {
  key: string;
  label: string;
  comparator: string;
  threshold: number;
  unit: string;
  value: number | null;
  status: string;
  /** Signed relative margin; positive = on the compliant side of the threshold. null when not computable. */
  margin: number | null;
};

function barPath(x0: number, x1: number, y: number, h: number) {
  const w = Math.abs(x1 - x0);
  const r = Math.min(4, w, h / 2);
  if (w < 0.5) return "";
  if (x1 >= x0)
    return `M${x0},${y} H${x1 - r} Q${x1},${y} ${x1},${y + r} V${y + h - r} Q${x1},${y + h} ${x1 - r},${y + h} H${x0} Z`;
  return `M${x0},${y} H${x1 + r} Q${x1},${y} ${x1},${y + r} V${y + h - r} Q${x1},${y + h} ${x1 + r},${y + h} H${x0} Z`;
}

const pct = (m: number) => `${m >= 0 ? "+" : "−"}${Math.abs(m * 100).toLocaleString("en-GB", { maximumFractionDigits: 1 })}%`;

export function CriteriaMarginChart({ rows, idPrefix }: { rows: MarginRow[]; idPrefix: string }) {
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const [tip, setTip] = useState<Tip>(null);
  const [active, setActive] = useState<string | null>(null);

  const plotted = rows.filter((r) => r.margin != null && Number.isFinite(r.margin));
  if (rows.length === 0) {
    return <p className="text-[13.5px] text-studio-mute">No acceptance criteria.</p>;
  }
  if (plotted.length === 0) {
    return <p className="text-[13.5px] text-studio-mute">Margins cannot be computed.</p>;
  }

  const ROW = 30;
  const BAR = 14;
  const labelW = Math.min(200, Math.round(width * 0.34));
  const statusW = 96;
  const m = { t: 6, b: 40 };
  const x0 = labelW + 8;
  const x1 = width - statusW - 8;
  const H = m.t + rows.length * ROW + m.b;
  const maxAbs = Math.max(...plotted.map((r) => Math.abs(r.margin as number)));
  // Symmetric domain rounded up to the next 10 %, capped at ±100 % (larger margins are clipped and marked).
  const d = Math.min(1, Math.max(0.1, Math.ceil(maxAbs * 1.05 * 10) / 10));
  const cx = (x0 + x1) / 2;
  const xAt = (v: number) => cx + (Math.max(-d, Math.min(d, v)) / d) * ((x1 - x0) / 2);
  const hatchId = `${idPrefix}-hatch`;

  const show = (r: MarginRow, i: number) => {
    setActive(r.key);
    setTip({
      x: r.margin != null ? xAt(r.margin) : cx,
      y: m.t + i * ROW + (ROW - BAR) / 2,
      value: r.margin != null ? `${pct(r.margin)} margin` : "Not evaluated",
      lines: [
        r.label,
        `value ${r.value != null ? fmtVal(r.value) : "—"} ${r.unit} · limit ${r.comparator} ${fmtVal(r.threshold)} ${r.unit}`,
        r.status === "PASSED" ? "Passed" : r.status === "FAILED" ? "Failed" : r.status.replace(/_/g, " ").toLowerCase(),
      ],
    });
  };
  const hide = () => {
    setActive(null);
    setTip(null);
  };

  return (
    <figure className="min-w-0">
      <div ref={ref} className="relative w-full" onPointerLeave={hide}>
        <svg
          width={width}
          height={H}
          role="img"
          aria-label="Signed margin of each acceptance criterion relative to its threshold. Positive means on the compliant side. Values are listed in the criteria table."
          className="block overflow-visible"
        >
          <defs>
            <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="var(--bad)" fillOpacity="0.35" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--bad)" strokeWidth="3" />
            </pattern>
          </defs>
          {[-d, -d / 2, 0, d / 2, d].map((t) => (
            <g key={t}>
              <line x1={xAt(t)} x2={xAt(t)} y1={m.t} y2={H - m.b} stroke={t === 0 ? MUTE : GRID} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={xAt(t)} y={H - m.b + 14} textAnchor="middle" fill={MUTE} fontSize={12} className="font-mono tabular-nums">
                {t === 0 ? "0" : pct(t)}
              </text>
            </g>
          ))}
          <text x={xAt(-d / 2)} y={H - 3} textAnchor="middle" fill={MUTE} fontSize={12} className="font-mono">
            beyond limit
          </text>
          <text x={xAt(d / 2)} y={H - 3} textAnchor="middle" fill={MUTE} fontSize={12} className="font-mono">
            within limit
          </text>
          {rows.map((r, i) => {
            const y = m.t + i * ROW;
            const by = y + (ROW - BAR) / 2;
            const failed = r.status === "FAILED";
            const passed = r.status === "PASSED";
            const clipped = r.margin != null && Math.abs(r.margin) > d;
            return (
              <g key={r.key}>
                <text x={labelW} y={y + ROW / 2} dy="0.32em" textAnchor="end" fill={TEXT} fontSize={12}>
                  {r.label.length > 30 ? `${r.label.slice(0, 29)}…` : r.label}
                </text>
                {r.margin != null ? (
                  <>
                    <path
                      d={barPath(cx, xAt(r.margin), by, BAR)}
                      fill={failed ? `url(#${hatchId})` : passed ? "var(--ok)" : "var(--na)"}
                      opacity={active && active !== r.key ? 0.55 : 1}
                    />
                    {clipped && (
                      <text x={xAt(r.margin) + (r.margin > 0 ? 4 : -4)} y={y + ROW / 2} dy="0.32em" textAnchor={r.margin > 0 ? "start" : "end"} fill={MUTE} fontSize={12}>
                        {r.margin > 0 ? "»" : "«"}
                      </text>
                    )}
                  </>
                ) : (
                  <text x={cx + 6} y={y + ROW / 2} dy="0.32em" fill={MUTE} fontSize={12}>
                    not evaluated
                  </text>
                )}
                <text x={width - statusW} y={y + ROW / 2} dy="0.32em" fill={TEXT} fontSize={12.5} className="font-mono tabular-nums">
                  {passed ? "✓ " : failed ? "✗ " : "– "}
                  {r.margin != null ? pct(r.margin) : "n/a"}
                </text>
                <rect
                  x={0}
                  y={y}
                  width={width}
                  height={ROW}
                  fill="transparent"
                  tabIndex={0}
                  role="button"
                  aria-label={`${r.label}: ${r.margin != null ? pct(r.margin) : "not evaluated"}, ${passed ? "passed" : failed ? "failed" : "not evaluated"}`}
                  onPointerEnter={() => show(r, i)}
                  onFocus={() => show(r, i)}
                  onBlur={hide}
                  className="outline-none focus-visible:stroke-studio-cyan"
                />
              </g>
            );
          })}
        </svg>
        <Tooltip tip={tip} />
      </div>
      <figcaption className="mt-2 text-[12.5px] text-studio-mute">Margin to limit. Hatched bars failed.{plotted.some((r) => Math.abs(r.margin as number) > d) && ` Clipped at ±${Math.round(d * 100)}%.`}</figcaption>
    </figure>
  );
}
