import { z } from "zod";
import {
  configSchemaFor,
  criterionSchema,
  IMPLEMENTED_STUDY_TYPES,
  MAX_MODES,
  METRIC_LABELS,
  METRICS_BY_TYPE,
  isImplementedType,
  validateStudySetup,
  type AnyStudyConfig,
  type Criterion,
  type SetupIssue,
  type StudyKind,
} from "./config";

/**
 * Study editing inputs (client-safe). Drafts may be incomplete (e.g. a constraint with no faces yet),
 * so they are stored with a lenient schema; submission re-validates with the strict per-type schema
 * (`configSchemaFor`) and `validateStudySetup` on the server.
 */

const draftFaces = z.array(z.number().int().positive()).max(5000);
const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const id = z.string().min(1).max(64);
// Engine-authored and user labels can be descriptive sentences; keep in sync with studyConfigSchema (unbounded).
const label = z.string().max(200).optional();
const draftMesh = z.object({
  sizeMm: z.number().positive().max(1e5).nullable().default(null),
  order: z.union([z.literal(1), z.literal(2)]).default(2),
});

const draftConstraint = z.discriminatedUnion("type", [
  z.object({ id, type: z.literal("FIXED"), label, faces: draftFaces }),
  z.object({
    id,
    type: z.literal("DISPLACEMENT"),
    label,
    faces: draftFaces,
    ux: z.number().finite().nullable(),
    uy: z.number().finite().nullable(),
    uz: z.number().finite().nullable(),
  }),
]);

const draftLoad = z.discriminatedUnion("type", [
  z.object({ id, type: z.literal("FORCE"), label, faces: draftFaces, vector: vec3 }),
  z.object({ id, type: z.literal("PRESSURE"), label, faces: draftFaces, magnitudeMpa: z.number().finite() }),
  z.object({ id, type: z.literal("GRAVITY"), label, vector: vec3 }),
]);

/** Static structural draft (unchanged). */
export const draftConfigSchema = z.object({
  units: z.literal("mm-N-MPa").default("mm-N-MPa"),
  mesh: draftMesh,
  constraints: z.array(draftConstraint).max(50).default([]),
  loads: z.array(draftLoad).max(50).default([]),
});
export type DraftConfig = z.infer<typeof draftConfigSchema>;

const draftThermalBc = z.discriminatedUnion("type", [
  z.object({ id, type: z.literal("TEMPERATURE"), label, faces: draftFaces, temperatureC: z.number().finite() }),
  z.object({ id, type: z.literal("HEAT_FLUX"), label, faces: draftFaces, fluxWm2: z.number().finite() }),
  z.object({ id, type: z.literal("CONVECTION"), label, faces: draftFaces, hWm2K: z.number().finite(), ambientC: z.number().finite() }),
  z.object({ id, type: z.literal("VOLUMETRIC_HEAT"), label, qWm3: z.number().finite() }),
]);

export const draftThermalConfigSchema = z.object({
  analysis: z.literal("THERMAL_STEADY"),
  units: z.literal("mm-W-degC").default("mm-W-degC"),
  mesh: draftMesh,
  unspecifiedFaces: z.literal("ADIABATIC").default("ADIABATIC"),
  boundaryConditions: z.array(draftThermalBc).max(50).default([]),
});
export type DraftThermalConfig = z.infer<typeof draftThermalConfigSchema>;

export const draftModalConfigSchema = z.object({
  analysis: z.literal("MODAL"),
  units: z.literal("mm-N-MPa").default("mm-N-MPa"),
  mesh: draftMesh,
  constraints: z.array(draftConstraint).max(50).default([]),
  modeCount: z.number().int().min(1).max(MAX_MODES).default(6),
  frequencyShiftHz: z.number().finite().positive().nullable().default(null),
});
export type DraftModalConfig = z.infer<typeof draftModalConfigSchema>;

export type AnyDraftConfig = DraftConfig | DraftThermalConfig | DraftModalConfig;

export function draftSchemaFor(type: string) {
  if (type === "THERMAL_STEADY") return draftThermalConfigSchema;
  if (type === "MODAL") return draftModalConfigSchema;
  return draftConfigSchema;
}

/** Study types the engine can actually run today. CFD and MOTION are planned integration points. */
export const SUPPORTED_STUDY_TYPES = IMPLEMENTED_STUDY_TYPES;

/** Parse `config` with the draft schema of `type`, reporting issues under `config.*`. */
function withTypedConfig<T extends { type: string; config: unknown }>(d: T, ctx: z.RefinementCtx) {
  const r = draftSchemaFor(d.type).safeParse(d.config);
  if (!r.success) {
    for (const i of r.error.issues) ctx.addIssue({ code: "custom", message: i.message, path: ["config", ...i.path.map((p) => (typeof p === "symbol" ? String(p) : p))] });
    return z.NEVER;
  }
  return { ...d, config: r.data as AnyDraftConfig };
}

export const studyInputSchema = z
  .object({
    revisionId: z.string().min(1),
    name: z.string().trim().min(2, "Name the study").max(140),
    type: z.enum(SUPPORTED_STUDY_TYPES).default("STATIC_STRUCTURAL"),
    materialId: z.string().min(1).nullable(),
    config: z.unknown(),
    criteria: z.array(criterionSchema).max(20).default([]),
    assumptions: z
      .string()
      .trim()
      .max(4000)
      .nullish()
      .transform((v) => v || null),
  })
  .transform((d, ctx) => withTypedConfig(d, ctx));

/**
 * PATCH body. Every field is optional and has NO defaults — zod v4 `.partial()` would still apply
 * `.default()`s, silently wiping criteria/assumptions that were not sent. `config` is validated against
 * the stored study's type by the route (`parseDraftConfig`); the type itself cannot change.
 */
export const studyPatchSchema = z.object({
  name: z.string().trim().min(2, "Name the study").max(140).optional(),
  materialId: z.string().min(1).nullable().optional(),
  config: z.unknown().optional(),
  criteria: z.array(criterionSchema).max(20).optional(),
  assumptions: z.string().trim().max(4000).nullable().optional(),
  clientVisible: z.boolean().optional(),
});

export function parseDraftConfig(type: string, config: unknown) {
  return draftSchemaFor(type).safeParse(config);
}

export function emptyConfig(): DraftConfig;
export function emptyConfig(type: "THERMAL_STEADY"): DraftThermalConfig;
export function emptyConfig(type: "MODAL"): DraftModalConfig;
export function emptyConfig(type?: string): AnyDraftConfig;
export function emptyConfig(type = "STATIC_STRUCTURAL"): AnyDraftConfig {
  const mesh = { sizeMm: null, order: 2 as const };
  if (type === "THERMAL_STEADY") return { analysis: "THERMAL_STEADY", units: "mm-W-degC", mesh, unspecifiedFaces: "ADIABATIC", boundaryConditions: [] };
  if (type === "MODAL") return { analysis: "MODAL", units: "mm-N-MPa", mesh, constraints: [], modeCount: 6, frequencyShiftHz: null };
  return { units: "mm-N-MPa", mesh, constraints: [], loads: [] };
}

/** Normalise criterion units to the metric's canonical unit. */
export function normaliseCriteria(c: Criterion[]): Criterion[] {
  return c.map((x) => ({ ...x, unit: METRIC_LABELS[x.metric].unit, requirementId: x.requirementId ?? null }));
}

/** Every boundary condition of a config, whatever its type (for id checks and summaries). */
export function allConditions(config: AnyDraftConfig): { id: string; type: string; label?: string; faces?: number[] }[] {
  if ("boundaryConditions" in config) return config.boundaryConditions;
  if ("loads" in config) return [...config.constraints, ...config.loads];
  return config.constraints;
}

/**
 * Full pre-submission check: strict schema + validateStudySetup + criteria/requirement checks.
 * Returns the strictly-parsed config when there are no schema errors.
 */
export function studySetupIssues(input: {
  type?: string;
  config: unknown;
  criteria: Criterion[];
  material: Parameters<typeof validateStudySetup>[0]["material"];
  revision: Parameters<typeof validateStudySetup>[0]["revision"];
  requirementIds?: string[] | null;
}): { issues: SetupIssue[]; config: AnyStudyConfig | null } {
  const type = input.type ?? "STATIC_STRUCTURAL";
  const issues: SetupIssue[] = [];
  if (!isImplementedType(type)) return { issues: [{ level: "error", message: `${type} studies are not supported by the engine yet.` }], config: null };
  const strict = configSchemaFor(type).safeParse(input.config);
  if (!strict.success) {
    for (const i of strict.error.issues) {
      const where = describePath(input.config, i.path);
      issues.push({ level: "error", message: `${where}${i.message}` });
    }
    // Still run the semantic checks on the lenient draft so the user sees everything at once.
    const draft = draftSchemaFor(type).safeParse(input.config);
    if (draft.success) issues.push(...validateStudySetup({ type, config: draft.data as AnyStudyConfig, material: input.material, revision: input.revision }));
    issues.push(...criteriaIssues(type, input));
    return { issues: dedupe(issues), config: null };
  }
  const config = strict.data as AnyStudyConfig;
  issues.push(...validateStudySetup({ type, config, material: input.material, revision: input.revision }));
  const ids = new Set<string>();
  for (const x of allConditions(config)) {
    if (ids.has(x.id)) issues.push({ level: "error", message: `Duplicate boundary condition id ${x.id}.` });
    ids.add(x.id);
  }
  issues.push(...criteriaIssues(type, input, config));
  return { issues: dedupe(issues), config };
}

function criteriaIssues(type: StudyKind, input: { criteria: Criterion[]; material: Parameters<typeof validateStudySetup>[0]["material"]; requirementIds?: string[] | null }, config?: AnyStudyConfig): SetupIssue[] {
  const issues: SetupIssue[] = [];
  const allowed = new Set<string>(METRICS_BY_TYPE[type]);
  if (input.criteria.length === 0) issues.push({ level: "warning", message: "No acceptance criteria — results will not be evaluated against requirements." });
  for (const c of input.criteria)
    if (!allowed.has(c.metric)) issues.push({ level: "error", message: `${METRIC_LABELS[c.metric].label} is not a result of a ${type.toLowerCase().replace("_", " ")} study.` });
  if (input.requirementIds) {
    const known = new Set(input.requirementIds);
    for (const c of input.criteria)
      if (c.requirementId && !known.has(c.requirementId)) issues.push({ level: "error", message: `Criterion links to an unknown requirement.` });
  }
  if (type === "STATIC_STRUCTURAL" && input.criteria.some((c) => c.metric === "min_safety_factor") && input.material && !input.material.yieldStrengthMpa)
    issues.push({ level: "error", message: "Safety-factor criterion needs a material with a yield strength." });
  if (type === "MODAL" && config && "modeCount" in config && config.frequencyShiftHz && input.criteria.some((c) => c.metric === "first_frequency_hz"))
    issues.push({ level: "warning", message: "With a frequency shift the lowest modes may be skipped, so the first-frequency criterion will be NOT EVALUATED." });
  return issues;
}

function describePath(cfg: unknown, path: PropertyKey[]): string {
  if (path.length < 2) return path.length ? `${String(path[0])}: ` : "";
  const [group, idx] = path;
  const arr = (cfg as Record<string, unknown> | null)?.[String(group)];
  const item = Array.isArray(arr) && typeof idx === "number" ? (arr[idx] as { label?: string; type?: string } | undefined) : undefined;
  const name = item?.label || item?.type?.toLowerCase() || `${String(group)} ${String(idx)}`;
  return `${name}: `;
}

function dedupe(issues: SetupIssue[]) {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const k = `${i.level}:${i.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
