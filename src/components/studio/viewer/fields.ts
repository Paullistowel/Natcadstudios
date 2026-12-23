import { displacementMagnitude, ncsrAnalysis, ncsrArray, type NcsrField, type NcsrMode } from "@/lib/ncsr";
import type { ResultFieldKey } from "./types";

export type FieldValues = { key: ResultFieldKey; label: string; unit: string; values: Float32Array; min: number; max: number };

type Option = { key: ResultFieldKey; label: string };

const STATIC_OPTIONS: (Option & { needs: "von_mises" | "displacement" })[] = [
  { key: "von_mises", label: "von Mises stress (nodal-averaged)", needs: "von_mises" },
  { key: "u_mag", label: "Displacement magnitude |u|", needs: "displacement" },
  { key: "ux", label: "Displacement uX (source frame)", needs: "displacement" },
  { key: "uy", label: "Displacement uY (source frame)", needs: "displacement" },
  { key: "uz", label: "Displacement uZ (source frame)", needs: "displacement" },
];
/** Kept for backwards compatibility (static structural options). */
export const FIELD_OPTIONS = STATIC_OPTIONS;

const THERMAL_OPTIONS: Option[] = [
  { key: "temperature", label: "Temperature (°C)" },
  { key: "q_mag", label: "Heat flux magnitude |q| (W/m², nodal-averaged)" },
  { key: "qx", label: "Heat flux qX (source frame)" },
  { key: "qy", label: "Heat flux qY (source frame)" },
  { key: "qz", label: "Heat flux qZ (source frame)" },
];

const MODAL_OPTIONS: Option[] = [
  { key: "u_mag", label: "Mode shape |φ| (normalised)" },
  { key: "ux", label: "Mode shape φX (normalised)" },
  { key: "uy", label: "Mode shape φY (normalised)" },
  { key: "uz", label: "Mode shape φZ (normalised)" },
];

export function availableFields(f: NcsrField): Option[] {
  const a = ncsrAnalysis(f.header);
  if (a === "THERMAL_STEADY") return THERMAL_OPTIONS.filter((o) => (o.key === "temperature" ? !!ncsrArray(f, "temperature") : !!ncsrArray(f, "heat_flux")));
  if (a === "MODAL") return f.displacement || (f.header.modes?.length ?? 0) > 0 ? MODAL_OPTIONS : [];
  return STATIC_OPTIONS.filter((o) => (o.needs === "von_mises" ? !!f.vonMises : !!f.displacement));
}

/** Natural modes in a MODAL result, in index order. */
export function modesOf(f: NcsrField | null): NcsrMode[] {
  return f && ncsrAnalysis(f.header) === "MODAL" ? [...(f.header.modes ?? [])].sort((a, b) => a.index - b.index) : [];
}

/**
 * The field to display: for MODAL results the selected mode's (normalised) shape is exposed as the
 * displacement array, so the contour, deformation and probe code paths are shared with static results.
 */
export function viewField(f: NcsrField, modeIndex: number): NcsrField {
  if (ncsrAnalysis(f.header) !== "MODAL") return f;
  const modes = modesOf(f);
  const m = modes.find((x) => x.index === modeIndex) ?? modes[0];
  return { ...f, displacement: m ? ncsrArray(f, m.field) : null };
}

function range(v: Float32Array) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    if (!Number.isFinite(x)) continue;
    if (x < min) min = x;
    if (x > max) max = x;
  }
  return min === Infinity ? { min: 0, max: 0 } : { min, max };
}

function component(a: Float32Array, c: number) {
  const n = a.length / 3;
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) v[i] = a[3 * i + c];
  return v;
}

/** Per-node scalar values for a field key. Min/max are computed from the data actually rendered. */
export function fieldValues(f: NcsrField, key: ResultFieldKey): FieldValues | null {
  const u = f.header.units;
  const analysis = ncsrAnalysis(f.header);
  if (key === "temperature") {
    const t = ncsrArray(f, "temperature");
    return t ? { key, label: "Temperature (nodal)", unit: u.temperature || "°C", values: t, ...range(t) } : null;
  }
  if (key === "q_mag" || key === "qx" || key === "qy" || key === "qz") {
    const q = ncsrArray(f, "heat_flux");
    if (!q) return null;
    const unit = u.heatFlux || "W/m²";
    if (key === "q_mag") {
      const v = displacementMagnitude(q);
      return { key, label: "Heat flux magnitude |q| (nodal-averaged)", unit, values: v, ...range(v) };
    }
    const c = key === "qx" ? 0 : key === "qy" ? 1 : 2;
    const v = component(q, c);
    return { key, label: `Heat flux q${"XYZ"[c]}`, unit, values: v, ...range(v) };
  }
  if (key === "von_mises") {
    if (!f.vonMises) return null;
    return { key, label: "von Mises stress (nodal-averaged)", unit: u.stress || "MPa", values: f.vonMises, ...range(f.vonMises) };
  }
  if (!f.displacement) return null;
  const modal = analysis === "MODAL";
  const unit = modal ? "(normalised)" : u.displacement || "mm";
  if (key === "u_mag") {
    const v = displacementMagnitude(f.displacement);
    return { key, label: modal ? "Mode shape |φ| — normalised, no physical magnitude" : "Displacement magnitude", unit, values: v, ...range(v) };
  }
  const c = key === "ux" ? 0 : key === "uy" ? 1 : 2;
  const v = component(f.displacement, c);
  return { key, label: modal ? `Mode shape φ${"XYZ"[c]} — normalised` : `Displacement ${key === "ux" ? "uX" : key === "uy" ? "uY" : "uZ"}`, unit, values: v, ...range(v) };
}

/** Every probe-able value at one node for the field on display (keys depend on the analysis). */
export function probeValues(f: NcsrField, node: number): Partial<Record<ResultFieldKey, number | null>> {
  const out: Partial<Record<ResultFieldKey, number | null>> = {};
  const vec = (a: Float32Array | null, prefix: "u" | "q") => {
    if (!a) return;
    const x = a[3 * node], y = a[3 * node + 1], z = a[3 * node + 2];
    out[`${prefix}_mag` as ResultFieldKey] = Math.hypot(x, y, z);
    out[`${prefix}x` as ResultFieldKey] = x;
    out[`${prefix}y` as ResultFieldKey] = y;
    out[`${prefix}z` as ResultFieldKey] = z;
  };
  if (f.vonMises) out.von_mises = f.vonMises[node];
  vec(f.displacement, "u");
  const t = ncsrArray(f, "temperature");
  if (t) out.temperature = t[node];
  vec(ncsrArray(f, "heat_flux"), "q");
  return out;
}

/** Max displacement magnitude and model diagonal → a deformation scale that makes the shape change visible. */
export function autoDeformScale(f: NcsrField): { auto: number; maxU: number; diag: number } {
  const p = f.positions;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    if (p[i] < minX) minX = p[i];
    if (p[i] > maxX) maxX = p[i];
    if (p[i + 1] < minY) minY = p[i + 1];
    if (p[i + 1] > maxY) maxY = p[i + 1];
    if (p[i + 2] < minZ) minZ = p[i + 2];
    if (p[i + 2] > maxZ) maxZ = p[i + 2];
  }
  const diag = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) || 1;
  let maxU = 0;
  if (f.displacement) {
    const d = f.displacement;
    for (let i = 0; i < d.length; i += 3) maxU = Math.max(maxU, Math.hypot(d[i], d[i + 1], d[i + 2]));
  }
  // Target: the largest displacement drawn as 5 % of the model diagonal.
  const auto = maxU > 0 ? (0.05 * diag) / maxU : 0;
  return { auto, maxU, diag };
}
