import "server-only";
import { z } from "zod";
import { db } from "../db";
import { HttpError } from "../http";
import { slugify } from "../ids";
import { zf } from "./guards";

const lines = () =>
  z.preprocess((v) => {
    if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
    if (typeof v === "string") return v.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    return [];
  }, z.array(z.string().max(500)).max(50));

const multi = () => z.preprocess((v) => (v === undefined || v === "" ? [] : Array.isArray(v) ? v : [v]), z.array(z.string().max(80)).max(20));

const slug = () => z.preprocess((v) => (typeof v === "string" ? slugify(v) : v), z.string().min(2, "Slug required").max(80));

export const CONTENT_TYPES = ["services", "industries", "portfolio"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export const serviceSchema = z.object({
  slug: slug(),
  title: zf.str(200),
  summary: zf.str(1000),
  body: zf.str(20000),
  group: z.enum(["DESIGN", "ANALYSIS", "VALIDATION", "DOCUMENTATION", "SECTOR", "SOFTWARE", "DIGITAL"]),
  availability: z.enum(["IMPLEMENTED", "MANUAL", "PLANNED"]),
  availabilityNote: zf.optStr(1000),
  deliverables: lines(),
  sortOrder: z.preprocess((v) => (v === "" || v === undefined ? 0 : Number(v)), z.number().int().min(0).max(10000)),
  published: zf.bool(),
});

export const industrySchema = z.object({
  slug: slug(),
  name: zf.str(200),
  summary: zf.str(1000),
  body: zf.str(20000),
  useCases: lines(),
  simulationTypes: lines(),
  workflow: lines(),
  sortOrder: z.preprocess((v) => (v === "" || v === undefined ? 0 : Number(v)), z.number().int().min(0).max(10000)),
  published: zf.bool(),
});

export const portfolioSchema = z.object({
  slug: slug(),
  title: zf.str(200),
  summary: zf.str(2000),
  industry: zf.str(80),
  disciplines: lines(),
  projectTypes: multi(),
  designation: z.enum(["CLIENT", "INTERNAL_DEMO", "SYNTHETIC_DEMO"]),
  clientName: zf.optStr(200),
  clientApprovalNote: zf.optStr(2000),
  problem: zf.str(10000),
  approach: zf.str(10000),
  testing: zf.optStr(10000),
  findings: zf.optStr(10000),
  deliverables: lines(),
  modelId: z.preprocess((v) => (v === "" ? null : v), z.string().max(64).nullable()).optional(),
  featuredJobId: z.preprocess((v) => (v === "" ? null : v), z.string().max(64).nullable()).optional(),
  sortOrder: z.preprocess((v) => (v === "" || v === undefined ? 0 : Number(v)), z.number().int().min(0).max(10000)),
  published: zf.bool(),
});

export function schemaFor(type: string) {
  if (type === "services") return serviceSchema;
  if (type === "industries") return industrySchema;
  if (type === "portfolio") return portfolioSchema;
  throw new HttpError(404, "Not found");
}

/** Honesty rules for portfolio entries. Returns blocking problems. */
export async function portfolioProblems(d: Partial<z.infer<typeof portfolioSchema>>, existing?: { designation: string; clientName: string | null; clientApprovalNote: string | null; published: boolean }) {
  const problems: string[] = [];
  const designation = d.designation ?? existing?.designation;
  const clientName = d.clientName !== undefined ? d.clientName : existing?.clientName;
  const approval = d.clientApprovalNote !== undefined ? d.clientApprovalNote : existing?.clientApprovalNote;
  const published = d.published ?? existing?.published ?? false;
  if (designation !== "CLIENT" && clientName) problems.push("A client name can only be shown for CLIENT designations.");
  if (published && designation === "CLIENT" && (!clientName || !approval))
    problems.push("A CLIENT project can only be published with the client name and a recorded disclosure approval note.");
  if (d.modelId) {
    const m = await db.model.findUnique({ where: { id: d.modelId }, select: { visibility: true } });
    if (!m) problems.push("Unknown model.");
    else if (published && m.visibility !== "PUBLIC") problems.push("A published portfolio project can only link a PUBLIC model.");
  }
  if (d.featuredJobId) {
    const j = await db.simulationJob.findUnique({ where: { id: d.featuredJobId }, select: { status: true, study: { select: { revision: { select: { model: { select: { visibility: true } } } } } } } });
    if (!j) problems.push("Unknown featured job.");
    else {
      if (j.status !== "SUCCEEDED") problems.push("The featured job must be SUCCEEDED.");
      if (j.study.revision.model.visibility !== "PUBLIC") problems.push("The featured job must belong to a PUBLIC model.");
    }
  }
  return problems;
}

/** Metrics are pulled from stored solver results only — never typed in. */
export async function metricsFromJob(jobId: string) {
  const r = await db.simulationResult.findUnique({ where: { jobId }, include: { job: { select: { status: true, study: { select: { type: true } } } } } });
  if (!r || r.job.status !== "SUCCEEDED") throw new HttpError(409, "The featured job has no stored solver result.");
  const out: { label: string; value: number; unit: string; source: "SOLVER"; jobId: string }[] = [];
  const m = (r.metrics && typeof r.metrics === "object" && !Array.isArray(r.metrics) ? r.metrics : {}) as Record<string, unknown>;
  const num = (k: string) => (typeof m[k] === "number" && Number.isFinite(m[k]) ? (m[k] as number) : null);
  const push = (label: string, value: number | null, unit: string) => value != null && out.push({ label, value, unit, source: "SOLVER", jobId });
  if (r.job.study.type === "THERMAL_STEADY") {
    push("Max temperature (steady state)", num("max_temperature_c"), "°C");
    push("Min temperature", num("min_temperature_c"), "°C");
    push("Max heat flux (integration-point max)", num("max_heat_flux_w_m2"), "W/m²");
    push("Heat through the part", num("heat_in_w"), "W");
  } else if (r.job.study.type === "MODAL") {
    push("First natural frequency", num("first_frequency_hz"), "Hz");
    const f = Array.isArray(m.frequencies_hz) ? (m.frequencies_hz as number[]) : [];
    f.slice(1).forEach((x, i) => push(`Natural frequency, mode ${i + 2}`, x, "Hz"));
  }
  if (r.maxVonMisesMpa != null) out.push({ label: "Max von Mises stress (integration-point max)", value: r.maxVonMisesMpa, unit: "MPa", source: "SOLVER", jobId });
  if (r.maxDisplacementMm != null) out.push({ label: "Max displacement", value: r.maxDisplacementMm, unit: "mm", source: "SOLVER", jobId });
  if (r.minSafetyFactor != null) out.push({ label: "Min safety factor (yield)", value: r.minSafetyFactor, unit: "-", source: "SOLVER", jobId });
  if (r.massKg != null) out.push({ label: "Mass", value: r.massKg, unit: "kg", source: "SOLVER", jobId });
  out.push({ label: "Mesh elements", value: r.elementCount, unit: r.elementType, source: "SOLVER", jobId });
  return out;
}

export function contentDelegate(type: ContentType) {
  if (type === "services") return db.service;
  if (type === "industries") return db.industry;
  return db.portfolioProject;
}
