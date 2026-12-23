"use client";

import { FlipHorizontal2, Magnet, PaintBucket, Trash2, X } from "lucide-react";
import { Glass } from "@/components/brand/glass";
import { cn } from "@/components/ui/cn";
import { IconButton } from "../ui";
import type { Axis, Measurement, Tool, ViewSettings } from "../viewer/types";

type Extent = { min: [number, number, number]; max: [number, number, number] } | null;

function Slider({ label, value, step, onChange, onSettled }: { label: string; value: number; step: number; onChange: (v: number) => void; onSettled?: () => void }) {
  return (
    <input
      type="range"
      aria-label={label}
      min={0}
      max={1}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={onSettled}
      onKeyUp={onSettled}
      className="st-range flex-1 min-w-[90px]"
      style={{ "--p": `${value * 100}%` } as React.CSSProperties}
    />
  );
}

const row = "st-in !relative pointer-events-auto max-w-full min-h-12 flex items-center gap-2.5 pl-4 pr-1.5 py-1 text-[13px]";
const value = "font-mono text-[12.5px] whitespace-nowrap text-right";

/** Controls and readouts of whatever is active, floating above the tool dock. One row per active tool. */
export function OptionRows(props: {
  tool: Tool;
  setTool: (t: Tool) => void;
  resultsMode: boolean;
  pending: number;
  measurements: Measurement[];
  onClearMeasurements: () => void;
  settings: ViewSettings;
  update: (p: Partial<ViewSettings>) => void;
  exploding: boolean;
  onExplodeClose: () => void;
  onExplodeSettled: () => void;
  sourceExtent: Extent;
  capAvailable: boolean;
}) {
  const { tool, settings, update, sourceExtent } = props;
  const s = settings.section;
  const set = (p: Partial<typeof s>) => update({ section: { ...s, ...p } });
  const i = s.axis === "x" ? 0 : s.axis === "y" ? 1 : 2;
  const pos = sourceExtent ? sourceExtent.min[i] + (sourceExtent.max[i] - sourceExtent.min[i]) * s.offset : null;
  const distance = tool === "measure-distance";
  const last = props.measurements[props.measurements.length - 1];

  return (
    <>
      {(distance || tool === "measure-angle") && (
        <Glass className={row}>
          <span aria-live="polite" className="text-studio-mute">{distance ? "Click two points" : "Click three points"} <span className={cn(value, "text-studio-text ml-1")}>{props.pending}/{distance ? 2 : 3}</span></span>
          {last && <span className={cn(value, "text-studio-text")}>{last.kind === "distance" ? `${last.value.toFixed(3)} mm` : `${last.value.toFixed(2)}°`}</span>}
          <IconButton tipSide="top" label="Snap to vertex" active={settings.snapToVertex} onClick={() => update({ snapToVertex: !settings.snapToVertex })}><Magnet className="size-4" aria-hidden /></IconButton>
          {props.measurements.length > 0 && <IconButton tipSide="top" label="Clear measurements" onClick={props.onClearMeasurements}><Trash2 className="size-4" aria-hidden /></IconButton>}
          <IconButton tipSide="top" label="Stop measuring" onClick={() => props.setTool("select")}><X className="size-4" aria-hidden /></IconButton>
        </Glass>
      )}
      {tool === "pick-faces" && (
        <Glass className={row}>
          <span aria-live="polite" className="text-studio-mute">Click a face. <span className="text-studio-text">Shift</span> adds or removes.</span>
          <IconButton tipSide="top" label="Stop picking" onClick={() => props.setTool("select")}><X className="size-4" aria-hidden /></IconButton>
        </Glass>
      )}
      {props.exploding && (
        <Glass className={cn(row, "w-[380px]")}>
          <Slider label="Explode distance" value={settings.explode} step={0.01} onChange={(v) => update({ explode: v })} onSettled={props.onExplodeSettled} />
          <span className={cn(value, "w-10")}>{Math.round(settings.explode * 100)}%</span>
          <IconButton tipSide="top" label="Reassemble" onClick={props.onExplodeClose}><X className="size-4" aria-hidden /></IconButton>
        </Glass>
      )}
      {s.enabled && (
        <Glass className={cn(row, "w-[560px] max-md:flex-wrap max-md:pl-2")}>
          <div role="radiogroup" aria-label="Section axis" className="flex rounded-full bg-studio-text/[0.07] p-0.5 -ml-2 max-md:ml-0">
            {(["x", "y", "z"] as Axis[]).map((a) => (
              <button key={a} type="button" role="radio" aria-checked={s.axis === a} aria-label={`${a.toUpperCase()} axis`} onClick={() => set({ axis: a })} className={cn("size-8 max-md:size-10 rounded-full font-mono text-[12.5px]", s.axis === a ? "bg-studio-cyan text-studio-bg" : "text-studio-mute hover:text-studio-text")}>
                {a.toUpperCase()}
              </button>
            ))}
          </div>
          <span className="contents max-md:order-last max-md:flex max-md:basis-full max-md:items-center max-md:gap-3 max-md:px-2">
            <Slider label="Section offset" value={s.offset} step={0.001} onChange={(v) => set({ offset: v })} />
            <span className={cn(value, "min-w-[6.6rem]")}>{pos != null ? `${pos.toFixed(2)} mm` : `${Math.round(s.offset * 100)}%`}</span>
          </span>
          <span className="flex max-md:ml-auto">
            <IconButton tipSide="top" label="Flip side" active={s.flip} onClick={() => set({ flip: !s.flip })}><FlipHorizontal2 className="size-4" aria-hidden /></IconButton>
            {!props.resultsMode && <IconButton tipSide="top" label={props.capAvailable ? "Fill cut faces" : "Fill needs a shaded view"} active={s.cap && props.capAvailable} disabled={!props.capAvailable} onClick={() => set({ cap: !s.cap })}><PaintBucket className="size-4" aria-hidden /></IconButton>}
            <IconButton tipSide="top" label="Section off" onClick={() => set({ enabled: false })}><X className="size-4" aria-hidden /></IconButton>
          </span>
        </Glass>
      )}
    </>
  );
}
