"use client";

import { EyeOff, Focus, X, ZoomIn } from "lucide-react";
import { Glass } from "@/components/brand/glass";
import { legendGradient } from "../viewer/colormap";
import { formatProbe } from "../viewer/result-scene";
import type { ResultDisplay } from "../viewer/types";
import { IconButton } from "../ui";

/** What is selected, and what can be done with it. */
export function SelectionReadout({ name, number, count, onZoom, onIsolate, onHide, onClear }: { name: string; number: string | null; count: number | null; onZoom: () => void; onIsolate: () => void; onHide: () => void; onClear: () => void }) {
  return (
    <Glass className="st-in !relative pointer-events-auto flex items-center gap-3 pl-5 pr-1.5 py-1.5 max-w-full">
      <div className="min-w-0" aria-live="polite">
        <p className="text-[14px] font-medium leading-tight truncate">{name}</p>
        {(number || count) && <p className="mt-0.5 font-mono text-[12px] leading-tight text-studio-mute whitespace-nowrap">{[number, count ? `×${count}` : null].filter(Boolean).join("  ")}</p>}
      </div>
      <div className="flex shrink-0">
        <IconButton tipSide="top" label="Zoom to (Z)" onClick={onZoom}><ZoomIn className="size-4" aria-hidden /></IconButton>
        <IconButton tipSide="top" label="Isolate (I)" onClick={onIsolate}><Focus className="size-4" aria-hidden /></IconButton>
        <IconButton tipSide="top" label="Hide (H)" onClick={onHide}><EyeOff className="size-4" aria-hidden /></IconButton>
        <IconButton tipSide="top" label="Clear (Esc)" onClick={onClear}><X className="size-4" aria-hidden /></IconButton>
      </div>
    </Glass>
  );
}

/** Contour scale. Ticks are evenly spaced field values between the field minimum and maximum. */
export function ResultLegend({ display, type, mode }: { display: ResultDisplay; type: string; mode: { index: number; frequencyHz: number } | null }) {
  const { min, max, unit, label } = display.values;
  const n = display.bands && display.bands <= 10 ? display.bands : 5;
  const ticks = Array.from({ length: n + 1 }, (_, i) => max - ((max - min) * i) / n);
  return (
    <Glass className="st-in !relative pointer-events-auto p-4 max-md:p-3" role="group" aria-label={`Colour scale: ${label}, ${formatProbe(min)} to ${formatProbe(max)} ${unit}`}>
      <p className="text-[13px] font-medium leading-tight max-w-[150px]">{label}</p>
      <p className="mt-1 font-mono text-[12px] leading-none text-studio-mute">{unit || "normalised"}</p>
      <div className="mt-4 flex gap-2.5 h-[200px] max-md:h-[104px]">
        <div className="w-3 rounded-full" style={{ background: legendGradient(display.bands) }} aria-hidden />
        <ol className="flex flex-col justify-between -my-[7px] font-mono text-[12px] leading-[14px]" aria-hidden>
          {ticks.map((t, i) => (
            <li key={i} className={i > 0 && i < n && n > 5 ? "max-md:hidden" : undefined}>{formatProbe(t)}</li>
          ))}
        </ol>
      </div>
      <p className="mt-4 font-mono text-[12px] leading-snug text-studio-mute max-w-[150px]">
        {type === "MODAL"
          ? <>Mode {mode?.index ?? "—"} · {mode ? formatProbe(mode.frequencyHz) : "—"} Hz<br />Not physical amplitude</>
          : type === "THERMAL_STEADY" || display.scale === 0
            ? "Undeformed"
            : `Deformed ×${formatProbe(display.scale)}`}
      </p>
    </Glass>
  );
}
