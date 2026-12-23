"use client";

import { MATERIAL_PRESETS, type MaterialPreset, type RenderMode, type ViewSettings } from "../viewer/types";
import { PanelSection, Range, Segmented, Toggle, note, studioInput } from "../ui";
import { gridCell } from "../viewer/helpers";

export const RENDER_MODES: { value: RenderMode; label: string }[] = [
  { value: "solid", label: "Shaded" },
  { value: "edges", label: "Edges" },
  { value: "wireframe", label: "Wireframe" },
  { value: "transparent", label: "X-ray" },
];

/** Scene settings that also apply to a result mesh. */
export function ScenePanel({ settings, update, sourceExtent }: { settings: ViewSettings; update: (patch: Partial<ViewSettings>) => void; sourceExtent: { min: [number, number, number]; max: [number, number, number] } | null }) {
  const extent = sourceExtent
    ? (() => {
        const s = [0, 1, 2].map((i) => sourceExtent.max[i] - sourceExtent.min[i]);
        return Math.max(s[0], s[1], Math.hypot(...s) * 0.35, 1);
      })()
    : null;
  return (
    <PanelSection title="Scene">
      <Toggle label={`Grid${extent ? `, ${gridCell(extent)} mm cells` : ""}`} checked={settings.grid} onChange={(v) => update({ grid: v })} />
      <Toggle label="Source axes" checked={settings.axes} onChange={(v) => update({ axes: v })} />
      <Segmented
        className="mt-2.5"
        label="Projection"
        value={settings.projection}
        onChange={(v) => update({ projection: v })}
        options={[
          { value: "perspective", label: "Perspective" },
          { value: "orthographic", label: "Orthographic" },
        ]}
      />
    </PanelSection>
  );
}

export function DisplayPanel(props: { settings: ViewSettings; update: (patch: Partial<ViewSettings>) => void; sourceExtent: { min: [number, number, number]; max: [number, number, number] } | null }) {
  const { settings, update } = props;
  return (
    <>
      <PanelSection title="Appearance">
        <div role="radiogroup" aria-label="Shading" className="grid grid-cols-2 gap-1">
          {RENDER_MODES.map((m) => {
            const on = settings.renderMode === m.value;
            return (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => update({ renderMode: m.value })}
                className={`h-9 max-md:h-11 px-3 rounded-full text-[13px] transition-colors duration-150 ${on ? "bg-studio-cyan text-studio-bg font-medium" : "bg-studio-text/[0.07] text-studio-mute hover:text-studio-text"}`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
        <label className="mt-4 mb-1.5 block text-[13px] text-studio-mute" htmlFor="mat-preset">Material</label>
        <div className="flex gap-1.5">
          <select id="mat-preset" className={studioInput} value={settings.materialPreset} onChange={(e) => update({ materialPreset: e.target.value as MaterialPreset, color: null })}>
            {(Object.keys(MATERIAL_PRESETS) as MaterialPreset[]).map((k) => (
              <option key={k} value={k}>{MATERIAL_PRESETS[k].label}</option>
            ))}
          </select>
          <input
            type="color"
            aria-label="Model colour"
            value={settings.color ?? MATERIAL_PRESETS[settings.materialPreset].color}
            onChange={(e) => update({ color: e.target.value })}
            className="h-9 max-md:h-11 w-11 shrink-0 bg-transparent rounded-full p-0.5 cursor-pointer"
          />
        </div>
        <p className={`${note} mt-2`}>Display only, not the analysis material.</p>
      </PanelSection>
      <PanelSection title="Lighting">
        <Segmented
          label="Lighting"
          value={settings.lighting}
          onChange={(v) => update({ lighting: v })}
          options={[
            { value: "studio", label: "Side key" },
            { value: "environment", label: "Even" },
            { value: "night", label: "Backlit" },
          ]}
        />
        <div className="mt-3">
          <Range label="Reflections" value={settings.envIntensity} min={0} max={2} step={0.05} onChange={(v) => update({ envIntensity: v })} display={`${Math.round(settings.envIntensity * 100)}%`} />
        </div>
        <Toggle label="Shadows" checked={settings.shadows} onChange={(v) => update({ shadows: v })} />
      </PanelSection>
      <ScenePanel {...props} />
    </>
  );
}
