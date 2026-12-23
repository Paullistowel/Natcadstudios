"use client";

import { metricLabel } from "@/lib/simulation/config";
import { draftConfigSchema, draftModalConfigSchema, draftThermalConfigSchema, type DraftConfig } from "@/lib/simulation/study-input";
import { fmtNum } from "@/lib/models/types";
import type { StudioRequirement } from "../data";

type Crit = { metric: string; comparator: string; threshold: number; unit?: string; requirementId?: string | null };
type Mat = {
  name: string;
  youngsModulusMpa?: number;
  poissonRatio?: number;
  densityKgM3?: number;
  yieldStrengthMpa?: number | null;
  thermalConductivity?: number | null;
  source?: string;
};

const vec = (v: number[]) => `[${v.map((x) => fmtNum(x, 4)).join(", ")}]`;
const faces = (f: number[]) => (f.length ? `${f.length} face${f.length === 1 ? "" : "s"} (${f.slice(0, 8).join(", ")}${f.length > 8 ? ", …" : ""})` : "no faces");

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[12.5px] text-studio-mute mb-1 font-medium">{title}</p>
      {children}
    </div>
  );
}

function Constraints({ list }: { list: DraftConfig["constraints"] }) {
  if (list.length === 0) return <p className="text-studio-mute">None</p>;
  return (
    <ul className="space-y-0.5">
      {list.map((x) => (
        <li key={x.id} className="text-studio-text">
          {x.label || (x.type === "FIXED" ? "Fixed support" : "Prescribed displacement")} — {faces(x.faces)}
          {x.type === "DISPLACEMENT" && <span className="font-mono text-[12px] text-studio-mute"> ux {x.ux ?? "free"} · uy {x.uy ?? "free"} · uz {x.uz ?? "free"} mm</span>}
        </li>
      ))}
    </ul>
  );
}

/** Readable rendering of a study config / job input snapshot: material, BCs, mesh, criteria (per study type). */
export function StudySummary({
  type = "STATIC_STRUCTURAL",
  config,
  criteria,
  material,
  requirements,
  extra,
}: {
  type?: string;
  config: unknown;
  criteria: unknown;
  material?: Mat | null;
  requirements?: StudioRequirement[];
  extra?: [string, React.ReactNode][];
}) {
  const crit: Crit[] = Array.isArray(criteria) ? (criteria as Crit[]) : [];
  const reqCode = (id?: string | null) => requirements?.find((r) => r.id === id)?.code;
  const parsed =
    type === "THERMAL_STEADY" ? draftThermalConfigSchema.safeParse(config) : type === "MODAL" ? draftModalConfigSchema.safeParse(config) : draftConfigSchema.safeParse(config);
  if (!parsed.success) return <p className="text-[12.5px] text-bad">This configuration could not be read.</p>;
  const c = parsed.data;

  let body: React.ReactNode;
  if ("boundaryConditions" in c) {
    body = (
      <Block title="Thermal boundary conditions">
        {c.boundaryConditions.length === 0 ? (
          <p className="text-studio-mute">None</p>
        ) : (
          <ul className="space-y-0.5">
            {c.boundaryConditions.map((x) => (
              <li key={x.id} className="text-studio-text">
                {x.type === "TEMPERATURE" && <>{x.label || "Temperature"} {fmtNum(x.temperatureC, 5)} °C — {faces(x.faces)}</>}
                {x.type === "HEAT_FLUX" && <>{x.label || "Heat flux"} {fmtNum(x.fluxWm2, 5)} W/m² into the body — {faces(x.faces)}</>}
                {x.type === "CONVECTION" && <>{x.label || "Convection"} h {fmtNum(x.hWm2K, 4)} W/m²·K to {fmtNum(x.ambientC, 4)} °C — {faces(x.faces)}</>}
                {x.type === "VOLUMETRIC_HEAT" && <>{x.label || "Volumetric heat"} {fmtNum(x.qWm3, 5)} W/m³ (whole solid)</>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-[12px] text-studio-mute">All other faces: adiabatic (insulated).</p>
      </Block>
    );
  } else if ("modeCount" in c) {
    body = (
      <>
        <Block title="Constraints">
          <Constraints list={c.constraints} />
          {c.constraints.length === 0 && <p className="text-[12px] text-studio-mute">Free-free: rigid-body modes are reported separately and excluded.</p>}
        </Block>
        <Block title="Modes">
          <p className="text-studio-text">
            {c.modeCount} mode{c.modeCount === 1 ? "" : "s"}
            {c.frequencyShiftHz ? ` nearest ${fmtNum(c.frequencyShiftHz)} Hz (frequency shift)` : ", lowest first"}
          </p>
        </Block>
      </>
    );
  } else {
    body = (
      <>
        <Block title="Constraints">
          <Constraints list={c.constraints} />
        </Block>
        <Block title="Loads">
          {c.loads.length === 0 ? (
            <p className="text-studio-mute">None</p>
          ) : (
            <ul className="space-y-0.5">
              {c.loads.map((x) => (
                <li key={x.id} className="text-studio-text">
                  {x.type === "FORCE" && <>{x.label || "Force"} {vec(x.vector)} N (|F| {fmtNum(Math.hypot(...x.vector), 4)} N) — {faces(x.faces)}</>}
                  {x.type === "PRESSURE" && <>{x.label || "Pressure"} {fmtNum(x.magnitudeMpa, 4)} MPa (inward normal) — {faces(x.faces)}</>}
                  {x.type === "GRAVITY" && <>{x.label || "Gravity"} {vec(x.vector)} m/s²</>}
                </li>
              ))}
            </ul>
          )}
        </Block>
      </>
    );
  }

  return (
    <div className="space-y-3 text-[12.5px]">
      {extra && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          {extra.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-studio-mute">{k}</dt>
              <dd className="text-studio-text font-mono text-[12px] break-all">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <Block title="Material">
        {material ? (
          <p className="text-studio-text">
            {material.name}
            {type === "THERMAL_STEADY" ? (
              <span className="block font-mono text-[12px] text-studio-mute">k {material.thermalConductivity != null ? `${fmtNum(material.thermalConductivity)} W/m·K` : "— (not defined)"}</span>
            ) : (
              material.youngsModulusMpa != null && (
                <span className="block font-mono text-[12px] text-studio-mute">
                  E {fmtNum(material.youngsModulusMpa)} MPa · ν {material.poissonRatio} · ρ {fmtNum(material.densityKgM3 ?? null)} kg/m³
                  {type === "STATIC_STRUCTURAL" && <> · σy {material.yieldStrengthMpa != null ? `${fmtNum(material.yieldStrengthMpa)} MPa` : "—"}</>}
                </span>
              )
            )}
            {material.source && <span className="block text-[12px] text-studio-mute">Source: {material.source}</span>}
          </p>
        ) : (
          <p className="text-warn">Not assigned</p>
        )}
      </Block>
      {body}
      <Block title="Mesh">
        <p className="text-studio-text">
          {c.mesh.sizeMm ? `${fmtNum(c.mesh.sizeMm)} mm target size` : "Automatic size (bbox diagonal / 30)"} · {c.mesh.order === 2 ? "quadratic tet10" : "linear tet4"}
        </p>
      </Block>
      <Block title="Acceptance criteria">
        {crit.length === 0 ? (
          <p className="text-studio-mute">None</p>
        ) : (
          <ul className="space-y-0.5">
            {crit.map((x, i) => (
              <li key={i} className="text-studio-text">
                {metricLabel(x.metric).label} {x.comparator} {fmtNum(x.threshold)} {x.unit ?? ""}
                {reqCode(x.requirementId) && <span className="text-studio-mute"> · {reqCode(x.requirementId)}</span>}
              </li>
            ))}
          </ul>
        )}
      </Block>
    </div>
  );
}
