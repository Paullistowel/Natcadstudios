"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Crosshair, Expand, Layers2, Maximize, MousePointer2, Rotate3d, Ruler, SquareSplitHorizontal, TriangleRight, type LucideIcon } from "lucide-react";
import { Glass } from "@/components/brand/glass";
import { cn } from "@/components/ui/cn";
import type { Mode } from "../data";
import { RENDER_MODES } from "../panels/display-panel";
import { Tip } from "../ui";
import type { StandardView, Tool, ViewSettings } from "../viewer/types";
import { VIEWS } from "../views";

function Command({ icon: Icon, label, shortcut, active, onClick, disabled, expanded }: { icon: LucideIcon; label: string; shortcut?: string; active?: boolean; onClick: () => void; disabled?: boolean; expanded?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={expanded === undefined ? active : undefined}
      aria-expanded={expanded}
      aria-keyshortcuts={shortcut}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "st-tip-host relative size-12 max-md:size-11 grid place-items-center rounded-full shrink-0 transition-colors duration-150 disabled:opacity-30 disabled:pointer-events-none",
        active || expanded ? "bg-studio-cyan text-studio-bg" : "text-studio-text hover:bg-studio-text/10",
      )}
    >
      <Icon className="size-[19px]" strokeWidth={1.6} aria-hidden />
      <Tip label={label} shortcut={shortcut} side="top" />
    </button>
  );
}

const Rule = () => <span aria-hidden className="w-px h-6 self-center bg-studio-line mx-1 shrink-0" />;
const item = "h-9 max-md:h-11 px-3 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors duration-150";

/** Viewport tools: pick and measure, cut and separate, look. Icons with tooltips and shortcuts. */
export function ToolDock(props: {
  mode: Mode;
  enabled: boolean;
  tool: Tool;
  setTool: (t: Tool) => void;
  settings: ViewSettings;
  update: (p: Partial<ViewSettings>) => void;
  exploding: boolean;
  onExplode: () => void;
  canExplode: boolean;
  onFit: () => void;
  onReset: () => void;
  onView: (v: StandardView) => void;
  /** Rows of the active tools, shown above the dock. */
  options: React.ReactNode;
  hidden: boolean;
}) {
  const { mode, tool, setTool, settings, update } = props;
  const results = mode === "RESULTS";
  const off = !props.enabled;
  const [menu, setMenu] = useState<"views" | "shading" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const flip = (t: Tool) => setTool(tool === t ? "select" : t);

  useEffect(() => {
    if (!menu) return;
    const down = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setMenu(null);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setMenu(null);
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key, true);
    };
  }, [menu]);

  return (
    <div
      ref={root}
      className={cn(
        "absolute z-30 pointer-events-none flex flex-col items-center gap-2.5 md:bottom-4 md:left-[var(--in-l)] md:right-[var(--in-r)] max-md:inset-x-3 max-md:bottom-[88px] transition-[left,right] duration-200 ease-[var(--ease-out)]",
        props.hidden && "max-md:hidden",
      )}
    >
      {props.options}
      {menu === "views" && (
        <Glass role="toolbar" aria-label="Standard views" className="st-in !relative pointer-events-auto flex flex-wrap justify-center p-1.5">
          {VIEWS.map((v) => (
            <button key={v.key} type="button" aria-keyshortcuts={v.n} title={`${v.label} (${v.n})`} onClick={() => props.onView(v.key)} className={cn(item, "text-studio-text hover:bg-studio-text/10")}>{v.label}</button>
          ))}
          <button type="button" onClick={props.onReset} className={cn(item, "text-studio-mute hover:text-studio-text")}>Reset</button>
          <button type="button" aria-pressed={settings.projection === "orthographic"} onClick={() => update({ projection: settings.projection === "perspective" ? "orthographic" : "perspective" })} className={cn(item, settings.projection === "orthographic" ? "bg-studio-cyan text-studio-bg" : "text-studio-text hover:bg-studio-text/10")}>Orthographic</button>
        </Glass>
      )}
      {menu === "shading" && !results && (
        <Glass role="radiogroup" aria-label="Shading" className="st-in !relative pointer-events-auto flex flex-wrap justify-center p-1.5">
          {RENDER_MODES.map((m) => (
            <button key={m.value} type="button" role="radio" aria-checked={settings.renderMode === m.value} onClick={() => update({ renderMode: m.value })} className={cn(item, settings.renderMode === m.value ? "bg-studio-cyan text-studio-bg" : "text-studio-text hover:bg-studio-text/10")}>{m.label}</button>
          ))}
        </Glass>
      )}
      <Glass role="toolbar" aria-label="Viewport tools" className="!relative pointer-events-auto max-w-full flex p-1.5 [--r-glass:30px]">
        {results ? (
          <Command icon={Crosshair} label="Probe" active={tool === "probe"} disabled={off} onClick={() => setTool("probe")} />
        ) : (
          <>
            <Command icon={MousePointer2} label="Select" shortcut="Esc" active={tool === "select"} disabled={off} onClick={() => setTool("select")} />
            <Command icon={Ruler} label="Distance" shortcut="M" active={tool === "measure-distance"} disabled={off} onClick={() => flip("measure-distance")} />
            <Command icon={TriangleRight} label="Angle" shortcut="A" active={tool === "measure-angle"} disabled={off} onClick={() => flip("measure-angle")} />
          </>
        )}
        <Rule />
        <Command icon={SquareSplitHorizontal} label="Section" shortcut="S" active={settings.section.enabled} disabled={off} onClick={() => update({ section: { ...settings.section, enabled: !settings.section.enabled } })} />
        {!results && props.canExplode && <Command icon={Expand} label="Explode" shortcut="E" active={props.exploding} disabled={off} onClick={props.onExplode} />}
        <Rule />
        <Command icon={Maximize} label="Fit" shortcut="F" disabled={off} onClick={props.onFit} />
        <Command icon={Rotate3d} label="Views" expanded={menu === "views"} disabled={off} onClick={() => setMenu(menu === "views" ? null : "views")} />
        {!results && <Command icon={settings.renderMode === "solid" ? Box : Layers2} label="Shading" expanded={menu === "shading"} disabled={off} onClick={() => setMenu(menu === "shading" ? null : "shading")} />}
      </Glass>
    </div>
  );
}
