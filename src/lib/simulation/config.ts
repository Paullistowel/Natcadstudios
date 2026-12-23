import { z } from "zod";

/**
 * Study configuration, discriminated by the study's `type` (SimulationStudy.type):
 *
 * * STATIC_STRUCTURAL — `studyConfigSchema` (unchanged since v1; no `analysis` key, so stored static configs,
 *   snapshots and their input hashes stay valid). Units mm · N · MPa · tonne.
 * * THERMAL_STEADY    — `thermalConfigSchema` ({ analysis: "THERMAL_STEADY", boundaryConditions }). Geometry in mm,
 *   inputs in SI as labelled: k W/(m·K) (from the material), T °C, q W/m², h W/(m²·K), Q W/m³. The engine converts
 *   them to mm · W · °C (see docs/ENGINE.md). Faces without a boundary condition are adiabatic (insulated).
 * * MODAL             — `modalConfigSchema` ({ analysis: "MODAL", constraints, modeCount, frequencyShiftHz }).
 *   Units mm · N · tonne · s → frequencies in Hz.
 *
 * Faces are referenced by B-rep face tags produced by the engine when it processes a STEP/IGES/BREP
 * revision (see docs/CONTRACTS.md — they appear as the `_FACE_ID` vertex attribute in the viewer GLB
 * and in ModelRevision.partTree[].faces).
 */

export const IMPLEMENTED_STUDY_TYPES = ["STATIC_STRUCTURAL", "THERMAL_STEADY", "MODAL"] as const;
export type StudyKind = (typeof IMPLEMENTED_STUDY_TYPES)[number];
/** Schema study types the engine cannot run (honest "planned" stubs). */
export const PLANNED_STUDY_TYPES = ["CFD", "MOTION"] as const;

export const STUDY_TYPE_LABELS: Record<string, { label: string; short: string; physics: string }> = {
  STATIC_STRUCTURAL: { label: "Static structural", short: "Static", physics: "Linear elastic, small strain" },
  THERMAL_STEADY: { label: "Steady-state thermal", short: "Thermal", physics: "Conduction with convection BCs, single solid" },
  MODAL: { label: "Modal", short: "Modal", physics: "Undamped natural frequencies and mode shapes" },
  CFD: { label: "CFD", short: "CFD", physics: "Planned — not available on this platform" },
  MOTION: { label: "Motion", short: "Motion", physics: "Planned — not available on this platform" },
};

export function isImplementedType(t: string): t is StudyKind {
  return (IMPLEMENTED_STUDY_TYPES as readonly string[]).includes(t);
}

const faces = z.array(z.number().int().positive()).min(1, "Select at least one face");
const vec3 = z.tuple([z.number(), z.number(), z.number()]);

export const constraintSchema = z.discriminatedUnion("type", [
  z.object({ id: z.string(), type: z.literal("FIXED"), label: z.string().optional(), faces }),
  z.object({
    id: z.string(),
    type: z.literal("DISPLACEMENT"),
    label: z.string().optional(),
    faces,
    /** Prescribed displacement in mm; null = free in that direction. */
    ux: z.number().nullable(),
    uy: z.number().nullable(),
    uz: z.number().nullable(),
  }),
]);

export const loadSchema = z.discriminatedUnion("type", [
  /** Total force (N) distributed over the selected faces in proportion to area. */
  z.object({ id: z.string(), type: z.literal("FORCE"), label: z.string().optional(), faces, vector: vec3 }),
  /** Uniform pressure (MPa) acting along the inward surface normal. */
  z.object({ id: z.string(), type: z.literal("PRESSURE"), label: z.string().optional(), faces, magnitudeMpa: z.number() }),
  /** Body acceleration in m/s² (e.g. [0,0,-9.81]); requires material density. */
  z.object({ id: z.string(), type: z.literal("GRAVITY"), label: z.string().optional(), vector: vec3 }),
]);

export const studyConfigSchema = z.object({
  units: z.literal("mm-N-MPa").default("mm-N-MPa"),
  mesh: z.object({
    /** Target element size in mm. null = automatic (bounding-box diagonal / 30). */
    sizeMm: z.number().positive().nullable().default(null),
    /** 1 = linear tetrahedra (C3D4/tet4), 2 = quadratic (tet10, recommended for stress). */
    order: z.union([z.literal(1), z.literal(2)]).default(2),
  }),
  constraints: z.array(constraintSchema).default([]),
  loads: z.array(loadSchema).default([]),
});

export type StudyConfig = z.infer<typeof studyConfigSchema>;
export type Constraint = z.infer<typeof constraintSchema>;
export type Load = z.infer<typeof loadSchema>;

/** Mesh settings shared by every study type. */
export const meshSchema = z.object({
  sizeMm: z.number().positive().nullable().default(null),
  order: z.union([z.literal(1), z.literal(2)]).default(2),
});

export const thermalBcSchema = z.discriminatedUnion("type", [
  /** Fixed temperature (°C) on the selected faces. */
  z.object({ id: z.string(), type: z.literal("TEMPERATURE"), label: z.string().optional(), faces, temperatureC: z.number().min(-273.15, "Below absolute zero") }),
  /** Uniform heat flux (W/m²) into the body (positive = heating). */
  z.object({ id: z.string(), type: z.literal("HEAT_FLUX"), label: z.string().optional(), faces, fluxWm2: z.number() }),
  /** Convection to an ambient: q_out = h (T − T∞), h in W/(m²·K), T∞ in °C. */
  z.object({
    id: z.string(),
    type: z.literal("CONVECTION"),
    label: z.string().optional(),
    faces,
    hWm2K: z.number().positive("Film coefficient must be positive"),
    ambientC: z.number().min(-273.15, "Below absolute zero"),
  }),
  /** Uniform heat generation (W/m³) in the whole solid. */
  z.object({ id: z.string(), type: z.literal("VOLUMETRIC_HEAT"), label: z.string().optional(), qWm3: z.number() }),
]);
export type ThermalBc = z.infer<typeof thermalBcSchema>;

export const thermalConfigSchema = z.object({
  analysis: z.literal("THERMAL_STEADY"),
  units: z.literal("mm-W-degC").default("mm-W-degC"),
  mesh: meshSchema,
  /** Faces without a boundary condition are insulated (zero heat flux). */
  unspecifiedFaces: z.literal("ADIABATIC").default("ADIABATIC"),
  boundaryConditions: z.array(thermalBcSchema).default([]),
});
export type ThermalConfig = z.infer<typeof thermalConfigSchema>;

export const MAX_MODES = 20;
export const modalConfigSchema = z.object({
  analysis: z.literal("MODAL"),
  units: z.literal("mm-N-MPa").default("mm-N-MPa"),
  mesh: meshSchema,
  /** FIXED / DISPLACEMENT (zero components only). Empty = free-free (six rigid-body modes near 0 Hz, excluded). */
  constraints: z.array(constraintSchema).default([]),
  modeCount: z.number().int().min(1, "At least 1 mode").max(MAX_MODES, `At most ${MAX_MODES} modes`).default(6),
  /** Optional: compute the modes nearest this frequency (Hz) instead of the lowest ones. */
  frequencyShiftHz: z.number().positive().nullable().default(null),
});
export type ModalConfig = z.infer<typeof modalConfigSchema>;

export type AnyStudyConfig = StudyConfig | ThermalConfig | ModalConfig;

/** Strict (submission) schema for a study type. */
export function configSchemaFor(type: string) {
  if (type === "THERMAL_STEADY") return thermalConfigSchema;
  if (type === "MODAL") return modalConfigSchema;
  return studyConfigSchema;
}

export const METRIC_KEYS = [
  "max_von_mises_mpa",
  "max_displacement_mm",
  "min_safety_factor",
  "max_temperature_c",
  "min_temperature_c",
  "max_heat_flux_w_m2",
  "first_frequency_hz",
] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

export const criterionSchema = z.object({
  metric: z.enum(METRIC_KEYS),
  comparator: z.enum(["<=", "<", ">=", ">"]),
  threshold: z.number(),
  unit: z.string(),
  requirementId: z.string().nullable().optional(),
});
export type Criterion = z.infer<typeof criterionSchema>;

export const METRIC_LABELS: Record<MetricKey, { label: string; unit: string }> = {
  max_von_mises_mpa: { label: "Max von Mises stress", unit: "MPa" },
  max_displacement_mm: { label: "Max displacement", unit: "mm" },
  min_safety_factor: { label: "Min safety factor (yield)", unit: "–" },
  max_temperature_c: { label: "Max temperature", unit: "°C" },
  min_temperature_c: { label: "Min temperature", unit: "°C" },
  max_heat_flux_w_m2: { label: "Max heat flux magnitude", unit: "W/m²" },
  first_frequency_hz: { label: "First natural frequency", unit: "Hz" },
};

/** Criteria metrics each study type produces. */
export const METRICS_BY_TYPE: Record<StudyKind, MetricKey[]> = {
  STATIC_STRUCTURAL: ["max_von_mises_mpa", "max_displacement_mm", "min_safety_factor"],
  THERMAL_STEADY: ["max_temperature_c", "min_temperature_c", "max_heat_flux_w_m2"],
  MODAL: ["first_frequency_hz"],
};

export function metricLabel(metric: string): { label: string; unit: string } {
  return (METRIC_LABELS as Record<string, { label: string; unit: string }>)[metric] ?? { label: metric, unit: "" };
}

export type SetupIssue = { level: "error" | "warning"; message: string };

type SetupMaterial = {
  youngsModulusMpa: number;
  poissonRatio: number;
  densityKgM3: number;
  yieldStrengthMpa: number | null;
  thermalConductivity?: number | null;
} | null;
type SetupRevision = { status: string; feaEligible: boolean; allFaces: number[] };

function revisionIssues(revision: SetupRevision): SetupIssue[] {
  const issues: SetupIssue[] = [];
  if (revision.status !== "READY") issues.push({ level: "error", message: "Model revision has not finished processing." });
  if (!revision.feaEligible)
    issues.push({ level: "error", message: "Revision is not a B-rep solid (STEP/IGES/BREP). Mesh-only formats cannot be meshed for FEA." });
  return issues;
}

/**
 * Pre-flight validation of a study before it may be queued. Mirrors the engine's own checks.
 * `type` defaults to STATIC_STRUCTURAL (the original behaviour); thermal and modal configs are dispatched.
 */
export function validateStudySetup(input: {
  type?: string;
  config: AnyStudyConfig;
  material: SetupMaterial;
  revision: SetupRevision;
}): SetupIssue[] {
  if (input.type === "THERMAL_STEADY") return validateThermal(input.config as ThermalConfig, input.material, input.revision);
  if (input.type === "MODAL") return validateModal(input.config as ModalConfig, input.material, input.revision);
  return validateStatic(input.config as StudyConfig, input.material, input.revision);
}

function validateStatic(config: StudyConfig, material: SetupMaterial, revision: SetupRevision): SetupIssue[] {
  const issues: SetupIssue[] = revisionIssues(revision);
  if (!material) issues.push({ level: "error", message: "Assign a material." });
  else {
    if (!(material.poissonRatio > -1 && material.poissonRatio < 0.5)) issues.push({ level: "error", message: "Poisson's ratio must be in (-1, 0.5)." });
    if (!material.yieldStrengthMpa) issues.push({ level: "warning", message: "Material has no yield strength; safety factor will not be computed." });
  }
  if (config.constraints.length === 0)
    issues.push({ level: "error", message: "No constraints defined — the model would be free to move (singular stiffness)." });
  if (config.loads.length === 0) issues.push({ level: "error", message: "No loads defined." });
  const known = new Set(revision.allFaces);
  const used = new Map<number, string>();
  for (const c of config.constraints) for (const f of c.faces) {
    if (!known.has(f)) issues.push({ level: "error", message: `Constraint references unknown face ${f}.` });
    used.set(f, "constraint");
  }
  for (const l of config.loads) {
    if (l.type === "GRAVITY") {
      if (material && !material.densityKgM3) issues.push({ level: "error", message: "Gravity load requires material density." });
      continue;
    }
    for (const f of l.faces) {
      if (!known.has(f)) issues.push({ level: "error", message: `Load references unknown face ${f}.` });
      if (used.get(f) === "constraint") issues.push({ level: "warning", message: `Face ${f} is both constrained and loaded; load on fixed DOFs is ignored.` });
    }
    if (l.type === "FORCE" && l.vector.every((v) => v === 0)) issues.push({ level: "warning", message: `${l.label || "Force"} has zero magnitude.` });
  }
  const onlyDisp = config.constraints.every((c) => c.type === "DISPLACEMENT");
  if (config.constraints.length > 0 && onlyDisp)
    issues.push({ level: "warning", message: "Only partial displacement constraints are defined; ensure all rigid-body modes are restrained." });
  return issues;
}

const THERMAL_BC_LABEL: Record<ThermalBc["type"], string> = {
  TEMPERATURE: "Temperature",
  HEAT_FLUX: "Heat flux",
  CONVECTION: "Convection",
  VOLUMETRIC_HEAT: "Volumetric heat",
};

function validateThermal(config: ThermalConfig, material: SetupMaterial, revision: SetupRevision): SetupIssue[] {
  const issues: SetupIssue[] = revisionIssues(revision);
  if (!material) issues.push({ level: "error", message: "Assign a material." });
  else if (!(material.thermalConductivity != null && material.thermalConductivity > 0))
    issues.push({ level: "error", message: "The material has no thermal conductivity (W/m·K); choose a material that defines it." });
  const bcs = config.boundaryConditions;
  if (bcs.length === 0) issues.push({ level: "error", message: "No thermal boundary conditions defined." });
  else if (!bcs.some((b) => b.type === "TEMPERATURE" || b.type === "CONVECTION"))
    issues.push({
      level: "error",
      message: "Add at least one TEMPERATURE or CONVECTION boundary condition — with only heat inputs the steady-state temperature is undetermined (singular problem).",
    });
  const known = new Set(revision.allFaces);
  const owner = new Map<number, string>();
  for (const b of bcs) {
    const name = b.label || THERMAL_BC_LABEL[b.type];
    if (b.type === "VOLUMETRIC_HEAT") {
      if (b.qWm3 === 0) issues.push({ level: "warning", message: `${name} is zero.` });
      continue;
    }
    for (const f of b.faces) {
      if (!known.has(f)) issues.push({ level: "error", message: `${name} references unknown face ${f}.` });
      const prev = owner.get(f);
      if (prev) issues.push({ level: "warning", message: `Face ${f} has two boundary conditions (${prev} and ${name}); a fixed temperature overrides the others, fluxes and convection add up.` });
      owner.set(f, name);
    }
    if (b.type === "HEAT_FLUX" && b.fluxWm2 === 0) issues.push({ level: "warning", message: `${name} is zero.` });
    if (b.type === "CONVECTION" && b.hWm2K > 1e5) issues.push({ level: "warning", message: `${name}: h = ${b.hWm2K} W/m²·K is unusually high (boiling/condensation range); check units.` });
  }
  const temps = new Set(bcs.filter((b) => b.type === "TEMPERATURE").map((b) => (b as { temperatureC: number }).temperatureC));
  const ambients = new Set(bcs.filter((b) => b.type === "CONVECTION").map((b) => (b as { ambientC: number }).ambientC));
  const hasSource = bcs.some((b) => (b.type === "HEAT_FLUX" && b.fluxWm2 !== 0) || (b.type === "VOLUMETRIC_HEAT" && b.qWm3 !== 0));
  if (bcs.length > 0 && !hasSource && new Set([...temps, ...ambients]).size <= 1)
    issues.push({ level: "warning", message: "No heat input and a single reference temperature: the result will be a uniform temperature." });
  return issues;
}

function validateModal(config: ModalConfig, material: SetupMaterial, revision: SetupRevision): SetupIssue[] {
  const issues: SetupIssue[] = revisionIssues(revision);
  if (!material) issues.push({ level: "error", message: "Assign a material." });
  else {
    if (!(material.youngsModulusMpa > 0)) issues.push({ level: "error", message: "Young's modulus must be positive." });
    if (!(material.poissonRatio > -1 && material.poissonRatio < 0.5)) issues.push({ level: "error", message: "Poisson's ratio must be in (-1, 0.5)." });
    if (!(material.densityKgM3 > 0)) issues.push({ level: "error", message: "Modal analysis requires the material density." });
  }
  const known = new Set(revision.allFaces);
  for (const c of config.constraints) {
    for (const f of c.faces) if (!known.has(f)) issues.push({ level: "error", message: `Constraint references unknown face ${f}.` });
    if (c.type === "DISPLACEMENT") {
      const vals = [c.ux, c.uy, c.uz];
      if (vals.some((v) => v != null && v !== 0))
        issues.push({ level: "error", message: `${c.label || "Displacement"}: modal constraints can only hold a component at 0 (leave it empty for free).` });
      if (vals.every((v) => v == null)) issues.push({ level: "warning", message: `${c.label || "Displacement"} restrains no component.` });
    }
  }
  if (config.constraints.length === 0)
    issues.push({ level: "warning", message: "No constraints (free-free): six rigid-body modes near 0 Hz will be found, reported separately and excluded from the elastic modes." });
  if (config.mesh.order === 1)
    issues.push({ level: "warning", message: "Linear tet4 elements are far too stiff in bending; natural frequencies will be over-predicted. Use quadratic tet10." });
  return issues;
}

export function compare(value: number, comparator: string, threshold: number): boolean {
  switch (comparator) {
    case "<=": return value <= threshold;
    case "<": return value < threshold;
    case ">=": return value >= threshold;
    case ">": return value > threshold;
    case "==": return Math.abs(value - threshold) < 1e-9 * Math.max(1, Math.abs(threshold));
    default: return false;
  }
}
