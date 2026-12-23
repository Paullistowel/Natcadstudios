/**
 * Client-safe types and helpers for models, revisions and the engine's JSON payloads
 * (docs/CONTRACTS.md §3). No server imports here — used by the Studio and library UIs.
 */

export type Vec3 = [number, number, number];

/** Bounding box in source CAD coordinates (Z-up, mm). */
export type Bbox = { min: Vec3; max: Vec3; size: Vec3 };

export type PartNode = {
  id: string;
  label: string;
  kind: "solid" | "mesh" | string;
  volume?: number | null;
  faces?: number[];
  bbox?: { min: Vec3; max: Vec3; size?: Vec3 } | null;
  children?: PartNode[];
};

export type IntegrityCheck = { name: string; status: "PASSED" | "WARNING" | "FAILED" | string; detail?: string };

export const VISIBILITY = {
  PRIVATE: "Private — engineering team",
  PROJECT: "Project — members incl. client",
  PUBLIC: "Public — anyone",
} as const;
export type Visibility = keyof typeof VISIBILITY;

export const FORMATS = ["STEP", "IGES", "BREP", "STL", "OBJ", "GLB", "GLTF"] as const;
export const BREP_FORMATS = ["STEP", "IGES", "BREP"] as const;

export function isBrepFormat(f: string | null | undefined) {
  return !!f && (BREP_FORMATS as readonly string[]).includes(f);
}

function isVec3(v: unknown): v is Vec3 {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && Number.isFinite(n));
}

/** Defensive parse of the `bbox` JSON column. */
export function parseBbox(raw: unknown): Bbox | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!isVec3(o.min) || !isVec3(o.max)) return null;
  const size: Vec3 = isVec3(o.size) ? o.size : [o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]];
  return { min: o.min, max: o.max, size };
}

/** Defensive parse of the `part_tree` JSON column. */
export function parsePartTree(raw: unknown): PartNode[] {
  if (!Array.isArray(raw)) return [];
  const walk = (n: unknown): PartNode | null => {
    if (!n || typeof n !== "object") return null;
    const o = n as Record<string, unknown>;
    const id = typeof o.id === "string" ? o.id : null;
    if (!id) return null;
    const faces = Array.isArray(o.faces) ? o.faces.filter((f): f is number => typeof f === "number") : undefined;
    const bb = o.bbox && typeof o.bbox === "object" ? (o.bbox as Record<string, unknown>) : null;
    return {
      id,
      label: typeof o.label === "string" ? o.label : typeof o.name === "string" ? (o.name as string) : id,
      kind: typeof o.kind === "string" ? o.kind : "solid",
      volume: typeof o.volume === "number" ? o.volume : null,
      faces,
      bbox: bb && isVec3(bb.min) && isVec3(bb.max) ? { min: bb.min, max: bb.max, size: isVec3(bb.size) ? bb.size : undefined } : null,
      children: Array.isArray(o.children) ? (o.children.map(walk).filter(Boolean) as PartNode[]) : undefined,
    };
  };
  return raw.map(walk).filter(Boolean) as PartNode[];
}

export function flattenParts(tree: PartNode[]): PartNode[] {
  const out: PartNode[] = [];
  const rec = (ns: PartNode[]) => ns.forEach((n) => { out.push(n); if (n.children) rec(n.children); });
  rec(tree);
  return out;
}

/** All B-rep face tags referenced by the part tree (used to validate BC face references). */
export function allFaceTags(tree: PartNode[]): number[] {
  const s = new Set<number>();
  for (const p of flattenParts(tree)) for (const f of p.faces ?? []) s.add(f);
  return [...s].sort((a, b) => a - b);
}

export function parseIntegrity(raw: unknown): IntegrityCheck[] {
  if (!raw || typeof raw !== "object") return [];
  const checks = (raw as { checks?: unknown }).checks;
  if (!Array.isArray(checks)) return [];
  return checks
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({ name: String(c.name ?? "Check"), status: String(c.status ?? "NOT_EVALUATED"), detail: c.detail != null ? String(c.detail) : undefined }));
}

// ── Formatting ────────────────────────────────────────────────

export function fmtNum(v: number | null | undefined, digits = 3): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) return v.toExponential(Math.max(1, digits - 1));
  return v.toLocaleString("en-GB", { maximumSignificantDigits: Math.max(digits, 1) + (a >= 1000 ? 2 : 0) });
}

export function fmtFixed(v: number | null | undefined, decimals = 2): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function fmtInt(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return Math.round(v).toLocaleString("en-GB");
}

export function fmtBboxSize(b: Bbox | null, units = "mm"): string {
  if (!b) return "—";
  return `${b.size.map((s) => fmtFixed(s, s >= 100 ? 1 : 2)).join(" × ")} ${units}`;
}

export function fmtDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleString("en-GB", { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function pctDelta(a: number | null | undefined, b: number | null | undefined): string {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) return "—";
  const d = b - a;
  if (a === 0) return d === 0 ? "0" : "n/a";
  const pct = (d / Math.abs(a)) * 100;
  return `${d >= 0 ? "+" : ""}${fmtNum(d, 4)} (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%)`;
}
