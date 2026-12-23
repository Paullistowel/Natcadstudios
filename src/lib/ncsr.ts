/**
 * Parser for the NCSR result-field format written by the engine (docs/CONTRACTS.md §5).
 * Client-safe (no Node APIs). Arrays are zero-copy views into the fetched buffer.
 */

export type NcsrArrayMeta = { offset: number; type: "float32" | "uint32"; count: number; min?: number; max?: number };

/** One natural mode in a MODAL result header (frequencies live in the header, shapes in `mode_<i>` arrays). */
export type NcsrMode = {
  index: number;
  /** Name of the N×3 array holding the shape (normalised so that max |φ| = 1; no physical magnitude). */
  field: string;
  frequencyHz: number;
  eigenvalue?: number;
  effectiveMassKg?: [number, number, number];
  effectiveMassFraction?: [number, number, number];
};

export type NcsrHeatBalance = {
  heatInW: number;
  heatOutW: number;
  imbalanceRel: number;
  byBc: { id: string | null; label: string; type: string; heatInW: number }[];
};

/**
 * NCSR v1 header. Static results carry `displacement` + `von_mises`; additive keys (still version 1, so older
 * parsers keep working) describe the other analyses:
 *  - THERMAL_STEADY: arrays `temperature` (N, °C) and `heat_flux` (N×3, W/m²), `heatBalance`.
 *  - MODAL: arrays `mode_1…mode_k` (N×3, normalised), `modes`, `rigidBodyModes`.
 */
export type NcsrHeader = {
  version: number;
  units: { length: string; displacement?: string; stress?: string; temperature?: string; heatFlux?: string; frequency?: string; modeShape?: string };
  nodeCount: number;
  triangleCount: number;
  arrays: Record<string, NcsrArrayMeta>;
  fields: { key: string; label: string; unit: string; components: number }[];
  solver?: string;
  jobId?: string;
  /** Absent for static structural files written before thermal/modal existed. */
  analysis?: "STATIC_STRUCTURAL" | "THERMAL_STEADY" | "MODAL";
  elementType?: string;
  surface?: string;
  maxVonMisesIntegrationPointMpa?: number;
  maxHeatFluxIntegrationPointWm2?: number;
  heatBalance?: NcsrHeatBalance;
  modes?: NcsrMode[];
  rigidBodyModes?: { index: number; frequencyHz: number }[];
  totalMassKg?: number;
  frequencyShiftHz?: number | null;
  modeShapeNormalisation?: string;
};

export type NcsrField = {
  header: NcsrHeader;
  positions: Float32Array;
  indices: Uint32Array;
  displacement: Float32Array | null;
  vonMises: Float32Array | null;
  faceId: Uint32Array | null;
  /** Any other arrays present, keyed by name. */
  extra: Record<string, Float32Array | Uint32Array>;
};

export function parseNcsr(buf: ArrayBuffer): NcsrField {
  const bytes = new Uint8Array(buf);
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== "NCSR") throw new Error("Not an NCSR result file");
  const headerLength = new DataView(buf).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + headerLength))) as NcsrHeader;
  if (header.version !== 1) throw new Error(`Unsupported NCSR version ${header.version}`);
  const blobStart = 8 + headerLength;
  if (blobStart % 4 !== 0) throw new Error("NCSR header is not 4-byte padded");

  const read = (name: string): Float32Array | Uint32Array | null => {
    const m = header.arrays[name];
    if (!m) return null;
    const start = blobStart + m.offset;
    if (start + m.count * 4 > buf.byteLength) throw new Error(`NCSR array ${name} out of bounds`);
    return m.type === "float32" ? new Float32Array(buf, start, m.count) : new Uint32Array(buf, start, m.count);
  };

  const positions = read("positions") as Float32Array | null;
  const indices = read("indices") as Uint32Array | null;
  if (!positions || !indices) throw new Error("NCSR file is missing geometry");
  const known = new Set(["positions", "indices", "displacement", "von_mises", "face_id"]);
  const extra: NcsrField["extra"] = {};
  for (const k of Object.keys(header.arrays)) if (!known.has(k)) extra[k] = read(k)!;

  return {
    header,
    positions,
    indices,
    displacement: read("displacement") as Float32Array | null,
    vonMises: read("von_mises") as Float32Array | null,
    faceId: read("face_id") as Uint32Array | null,
    extra,
  };
}

export async function fetchNcsr(url: string, signal?: AbortSignal): Promise<NcsrField> {
  const res = await fetch(url, { signal, credentials: "same-origin" });
  if (!res.ok) throw new Error(`Failed to load result field (${res.status})`);
  return parseNcsr(await res.arrayBuffer());
}

/** Displacement magnitude per node. */
export function displacementMagnitude(d: Float32Array): Float32Array {
  const n = d.length / 3;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.hypot(d[3 * i], d[3 * i + 1], d[3 * i + 2]);
  return out;
}

/** Analysis type of a result file (files without the key are static structural). */
export function ncsrAnalysis(h: NcsrHeader): "STATIC_STRUCTURAL" | "THERMAL_STEADY" | "MODAL" {
  return h.analysis ?? "STATIC_STRUCTURAL";
}

/** Named float array (e.g. `temperature`, `heat_flux`, `mode_3`), or null when absent. */
export function ncsrArray(f: NcsrField, name: string): Float32Array | null {
  if (name === "displacement") return f.displacement;
  if (name === "von_mises") return f.vonMises;
  const a = f.extra[name];
  return a instanceof Float32Array ? a : null;
}
