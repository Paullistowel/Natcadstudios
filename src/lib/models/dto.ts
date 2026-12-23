import type { Material, Model, ModelRevision, SimulationJob, SimulationResult, SimulationStudy } from "@prisma/client";
import { parseBbox, parseIntegrity, parsePartTree, type Bbox, type IntegrityCheck, type PartNode } from "./types";

/**
 * Plain-JSON shapes passed from server components / APIs to client components.
 * Keep these free of internal-only fields (locks, storage keys).
 */

export type RevisionDTO = {
  id: string;
  modelId: string;
  revision: number;
  label: string | null;
  changeNote: string | null;
  sourceFormat: string;
  sourceFileId: string;
  viewerFileId: string | null;
  status: string;
  units: string;
  bbox: Bbox | null;
  volume: number | null;
  surfaceArea: number | null;
  triangleCount: number | null;
  partTree: PartNode[];
  feaEligible: boolean;
  integrity: IntegrityCheck[];
  processingLog: string | null;
  processedAt: string | null;
  createdAt: string;
};

export function revisionDTO(r: ModelRevision, opts: { includeLog?: boolean } = {}): RevisionDTO {
  return {
    id: r.id,
    modelId: r.modelId,
    revision: r.revision,
    label: r.label,
    changeNote: r.changeNote,
    sourceFormat: r.sourceFormat,
    sourceFileId: r.sourceFileId,
    viewerFileId: r.viewerFileId,
    status: r.status,
    units: r.units,
    bbox: parseBbox(r.bbox),
    volume: r.volume,
    surfaceArea: r.surfaceArea,
    triangleCount: r.triangleCount,
    partTree: parsePartTree(r.partTree),
    feaEligible: r.feaEligible,
    integrity: parseIntegrity(r.integrity),
    // Processing logs can contain engine paths; only the team sees them.
    processingLog: opts.includeLog ? r.processingLog : r.status === "FAILED" ? "Processing failed." : null,
    processedAt: r.processedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

export type ModelDTO = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  projectId: string | null;
  industry: string | null;
  discipline: string | null;
  componentType: string | null;
  ownership: string;
  licence: string | null;
  attribution: string | null;
  sourceUrl: string | null;
  visibility: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
};

export function modelDTO(m: Model): ModelDTO {
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    description: m.description,
    projectId: m.projectId,
    industry: m.industry,
    discipline: m.discipline,
    componentType: m.componentType,
    ownership: m.ownership,
    licence: m.licence,
    attribution: m.attribution,
    sourceUrl: m.sourceUrl,
    visibility: m.visibility,
    tags: m.tags,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

export type MaterialDTO = {
  id: string;
  name: string;
  category: string;
  youngsModulusMpa: number;
  poissonRatio: number;
  densityKgM3: number;
  yieldStrengthMpa: number | null;
  ultimateStrengthMpa: number | null;
  thermalConductivity: number | null;
  source: string;
  notes: string | null;
};

export function materialDTO(m: Material): MaterialDTO {
  return {
    id: m.id,
    name: m.name,
    category: m.category,
    youngsModulusMpa: m.youngsModulusMpa,
    poissonRatio: m.poissonRatio,
    densityKgM3: m.densityKgM3,
    yieldStrengthMpa: m.yieldStrengthMpa,
    ultimateStrengthMpa: m.ultimateStrengthMpa,
    thermalConductivity: m.thermalConductivity,
    source: m.source,
    notes: m.notes,
  };
}

export type CriterionEval = { metric: string; comparator: string; threshold: number; unit: string; value: number | null; status: string; requirementId?: string | null };

export type ResultDTO = {
  id: string;
  nodeCount: number;
  elementCount: number;
  elementType: string;
  maxVonMisesMpa: number | null;
  maxDisplacementMm: number | null;
  minSafetyFactor: number | null;
  reactionForceN: number[] | null;
  appliedForceN: number[] | null;
  massKg: number | null;
  residual: number | null;
  meshQuality: Record<string, unknown> | null;
  metrics: Record<string, unknown>;
  fieldFileId: string | null;
  meshFileId: string | null;
  criteriaEvaluation: CriterionEval[];
  createdAt: string;
};

const numArr = (v: unknown): number[] | null => (Array.isArray(v) && v.every((x) => typeof x === "number") ? (v as number[]) : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function resultDTO(r: SimulationResult): ResultDTO {
  const evals = Array.isArray(r.criteriaEvaluation) ? (r.criteriaEvaluation as unknown[]) : [];
  return {
    id: r.id,
    nodeCount: r.nodeCount,
    elementCount: r.elementCount,
    elementType: r.elementType,
    maxVonMisesMpa: r.maxVonMisesMpa,
    maxDisplacementMm: r.maxDisplacementMm,
    minSafetyFactor: r.minSafetyFactor,
    reactionForceN: numArr(r.reactionForceN),
    appliedForceN: numArr(r.appliedForceN),
    massKg: r.massKg,
    residual: r.residual,
    meshQuality: obj(r.meshQuality),
    metrics: obj(r.metrics) ?? {},
    fieldFileId: r.fieldFileId,
    meshFileId: r.meshFileId,
    criteriaEvaluation: evals
      .map((e) => obj(e))
      .filter((e): e is Record<string, unknown> => !!e)
      .map((e) => ({
        metric: String(e.metric ?? ""),
        comparator: String(e.comparator ?? ""),
        threshold: Number(e.threshold),
        unit: String(e.unit ?? ""),
        value: typeof e.value === "number" ? e.value : null,
        status: String(e.status ?? "NOT_EVALUATED"),
        requirementId: typeof e.requirementId === "string" ? e.requirementId : null,
      })),
    createdAt: r.createdAt.toISOString(),
  };
}

export type JobDTO = {
  id: string;
  studyId: string;
  status: string;
  stage: string | null;
  progress: number;
  error: string | null;
  solver: string | null;
  solverVersion: string | null;
  mesher: string | null;
  workerId: string | null;
  attempts: number;
  cancelRequested: boolean;
  inputHash: string;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  /** Last part of the worker log. */
  logTail: string;
  logLength: number;
  result: ResultDTO | null;
};

export function jobDTO(j: SimulationJob & { result?: SimulationResult | null }, opts: { tail?: number } = {}): JobDTO {
  const tail = opts.tail ?? 6000;
  return {
    id: j.id,
    studyId: j.studyId,
    status: j.status,
    stage: j.stage,
    progress: j.progress,
    error: j.error,
    solver: j.solver,
    solverVersion: j.solverVersion,
    mesher: j.mesher,
    workerId: j.workerId,
    attempts: j.attempts,
    cancelRequested: j.cancelRequested,
    inputHash: j.inputHash,
    queuedAt: j.queuedAt.toISOString(),
    startedAt: j.startedAt?.toISOString() ?? null,
    finishedAt: j.finishedAt?.toISOString() ?? null,
    logTail: j.log.length > tail ? j.log.slice(-tail) : j.log,
    logLength: j.log.length,
    // Results are only ever exposed for jobs the worker marked SUCCEEDED.
    result: j.status === "SUCCEEDED" && j.result ? resultDTO(j.result) : null,
  };
}

export type StudyDTO = {
  id: string;
  projectId: string | null;
  revisionId: string;
  name: string;
  type: string;
  materialId: string | null;
  config: unknown;
  criteria: unknown;
  assumptions: string | null;
  clientVisible: boolean;
  createdAt: string;
  updatedAt: string;
};

export function studyDTO(s: SimulationStudy): StudyDTO {
  return {
    id: s.id,
    projectId: s.projectId,
    revisionId: s.revisionId,
    name: s.name,
    type: s.type,
    materialId: s.materialId,
    config: s.config,
    criteria: s.criteria,
    assumptions: s.assumptions,
    clientVisible: s.clientVisible,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}
