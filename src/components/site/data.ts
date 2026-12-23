import "server-only";
import { db } from "@/lib/db";

/**
 * Public read helpers for the marketing site. Everything here returns data that is safe for
 * anonymous visitors: only PUBLIC models, PUBLIC files and published content.
 * Simulation numbers come exclusively from `simulation_results` rows written by the engine worker.
 */

export type PublicResult = {
  jobId: string;
  fieldFileId: string | null;
  finishedAt: string | null;
  solver: string | null;
  solverVersion: string | null;
  mesher: string | null;
  studyName: string;
  materialName: string | null;
  nodeCount: number;
  elementCount: number;
  elementType: string;
  maxVonMisesMpa: number | null;
  maxDisplacementMm: number | null;
  minSafetyFactor: number | null;
  massKg: number | null;
  residual: number | null;
  appliedForceN: number[] | null;
  meshQuality: { minSICN?: number; meanSICN?: number; poorElements?: number } | null;
  revision: number;
  /** STATIC_STRUCTURAL | THERMAL_STEADY | MODAL. Thermal/modal values live in `metrics` (unit-suffixed keys). */
  studyType: string;
  metrics: Record<string, unknown>;
};

export type PublicModel = {
  id: string;
  slug: string;
  name: string;
  ownership: string;
  licence: string | null;
  attribution: string | null;
  viewerFileId: string | null;
  revision: number | null;
  sourceFormat: string | null;
  triangleCount: number | null;
  bbox: { size?: number[] } | null;
};

/** Model lookup that only ever returns PUBLIC models. */
export async function getPublicModel(slug: string): Promise<PublicModel | null> {
  const model = await db.model.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, visibility: true, ownership: true, licence: true, attribution: true },
  });
  if (!model || model.visibility !== "PUBLIC") return null;
  const rev = await db.modelRevision.findFirst({
    where: { modelId: model.id, status: "READY" },
    orderBy: { revision: "desc" },
    select: { revision: true, viewerFileId: true, sourceFormat: true, triangleCount: true, bbox: true },
  });
  let viewerFileId: string | null = null;
  if (rev?.viewerFileId) {
    const f = await db.storedFile.findUnique({ where: { id: rev.viewerFileId }, select: { visibility: true } });
    if (f?.visibility === "PUBLIC") viewerFileId = rev.viewerFileId;
  }
  return {
    id: model.id,
    slug: model.slug,
    name: model.name,
    ownership: model.ownership,
    licence: model.licence,
    attribution: model.attribution,
    viewerFileId,
    revision: rev?.revision ?? null,
    sourceFormat: rev?.sourceFormat ?? null,
    triangleCount: rev?.triangleCount ?? null,
    bbox: (rev?.bbox as PublicModel["bbox"]) ?? null,
  };
}

/**
 * Latest SUCCEEDED simulation job for a PUBLIC model (or the preferred job if it qualifies).
 * Returns null when no solver result exists — callers must show a "pending" state, never placeholders.
 */
export async function getPublicResult(modelId: string, preferredJobId?: string | null): Promise<PublicResult | null> {
  const include = {
    result: true,
    study: { select: { name: true, type: true, material: { select: { name: true } }, revision: { select: { revision: true, modelId: true } } } },
  } as const;
  const where = { status: "SUCCEEDED" as const, result: { isNot: null }, study: { revision: { modelId } } };
  let job = preferredJobId ? await db.simulationJob.findFirst({ where: { ...where, id: preferredJobId }, include }) : null;
  // Without a featured job, prefer the latest static result (the original behaviour for models that also have
  // thermal/modal studies), then the latest result of any type.
  if (!job) job = await db.simulationJob.findFirst({ where: { ...where, study: { ...where.study, type: "STATIC_STRUCTURAL" } }, include, orderBy: [{ finishedAt: "desc" }, { queuedAt: "desc" }] });
  if (!job) job = await db.simulationJob.findFirst({ where, include, orderBy: [{ finishedAt: "desc" }, { queuedAt: "desc" }] });
  if (!job || !job.result) return null;
  const r = job.result;

  let fieldFileId: string | null = null;
  if (r.fieldFileId) {
    const f = await db.storedFile.findUnique({ where: { id: r.fieldFileId }, select: { visibility: true } });
    if (f?.visibility === "PUBLIC") fieldFileId = r.fieldFileId;
  }
  const applied = Array.isArray(r.appliedForceN) ? (r.appliedForceN as unknown[]).map(Number) : null;
  return {
    jobId: job.id,
    fieldFileId,
    finishedAt: job.finishedAt?.toISOString() ?? null,
    solver: job.solver,
    solverVersion: job.solverVersion,
    mesher: job.mesher,
    studyName: job.study.name,
    materialName: job.study.material?.name ?? null,
    nodeCount: r.nodeCount,
    elementCount: r.elementCount,
    elementType: r.elementType,
    maxVonMisesMpa: r.maxVonMisesMpa,
    maxDisplacementMm: r.maxDisplacementMm,
    minSafetyFactor: r.minSafetyFactor,
    massKg: r.massKg,
    residual: r.residual,
    appliedForceN: applied && applied.every(Number.isFinite) ? applied : null,
    meshQuality: (r.meshQuality as PublicResult["meshQuality"]) ?? null,
    revision: job.study.revision.revision,
    studyType: job.study.type,
    metrics: r.metrics && typeof r.metrics === "object" && !Array.isArray(r.metrics) ? (r.metrics as Record<string, unknown>) : {},
  };
}

/** The homepage simulation chapter: real result field of the public demo L-bracket, if solved. */
export async function getHomepageDemoResult() {
  try {
    const model = await getPublicModel("demo-l-bracket");
    if (!model) return null;
    const result = await getPublicResult(model.id);
    if (!result) return null;
    return { modelName: model.name, modelSlug: model.slug, ...result };
  } catch (err) {
    console.error("[site] demo result lookup failed", err);
    return null;
  }
}

/** Portfolio → model, resolving by stored modelId or by the `demo-<slug>` convention. */
export async function resolvePortfolioModel(p: { slug: string; modelId: string | null }) {
  if (p.modelId) {
    const m = await db.model.findUnique({ where: { id: p.modelId }, select: { slug: true } });
    if (m) return getPublicModel(m.slug);
  }
  return getPublicModel(`demo-${p.slug}`);
}

export async function getPublishedPortfolio() {
  return db.portfolioProject.findMany({
    where: { published: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      slug: true, title: true, summary: true, industry: true, disciplines: true, projectTypes: true, designation: true, clientName: true,
      model: { select: { slug: true, visibility: true } },
    },
  });
}

/** Safe wrapper: content tables may be empty before seeding; never crash a public page. */
export async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.error("[site] query failed", err);
    return fallback;
  }
}
