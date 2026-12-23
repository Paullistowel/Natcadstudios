import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { handle, jsonError } from "@/lib/http";
import { projectStudiesWhere } from "@/lib/models/access";
import { resultDTO } from "@/lib/models/dto";
import { csvRow } from "@/lib/simulation/results";

/**
 * GET /api/results?projectId=…[&format=csv] — SUCCEEDED results across a project's (visible) studies,
 * for the Results Centre comparison table. Clients only get clientVisible studies. Columns that do not apply to a
 * study type (e.g. stress for a thermal study) are null — values only ever come from stored solver results.
 */
export const GET = handle(async (req: Request) => {
  const user = await requireUser();
  const sp = new URL(req.url).searchParams;
  const projectId = sp.get("projectId");
  if (!projectId) return jsonError(400, "projectId is required");
  const access = await requireProjectAccess(user, projectId);
  const jobs = await db.simulationJob.findMany({
    where: { status: "SUCCEEDED", result: { isNot: null }, study: projectStudiesWhere(access, projectId) },
    orderBy: { finishedAt: "asc" },
    include: { result: true, study: { include: { revision: { include: { model: { select: { id: true, name: true, slug: true } } } } } } },
  });
  const rows = jobs.map((j) => {
    const r = resultDTO(j.result!);
    const pass = r.criteriaEvaluation.filter((c) => c.status === "PASSED").length;
    const fail = r.criteriaEvaluation.filter((c) => c.status === "FAILED").length;
    const m = r.metrics;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return {
      jobId: j.id,
      studyId: j.studyId,
      study: j.study.name,
      studyType: j.study.type,
      model: j.study.revision.model.name,
      modelSlug: j.study.revision.model.slug,
      revision: j.study.revision.revision,
      maxVonMisesMpa: r.maxVonMisesMpa,
      maxDisplacementMm: r.maxDisplacementMm,
      minSafetyFactor: r.minSafetyFactor,
      massKg: r.massKg,
      maxTemperatureC: n(m.max_temperature_c),
      minTemperatureC: n(m.min_temperature_c),
      maxHeatFluxWm2: n(m.max_heat_flux_w_m2),
      firstFrequencyHz: n(m.first_frequency_hz),
      nodes: r.nodeCount,
      elements: r.elementCount,
      residual: r.residual,
      criteriaPassed: pass,
      criteriaFailed: fail,
      criteriaTotal: r.criteriaEvaluation.length,
      inputHash: j.inputHash,
      finishedAt: j.finishedAt?.toISOString() ?? null,
    };
  });
  if (sp.get("format") === "csv") {
    const header = Object.keys(rows[0] ?? { jobId: "" });
    const body = [csvRow(header), ...rows.map((r) => csvRow(header.map((h) => (r as Record<string, unknown>)[h])))].join("\r\n");
    return new Response(body, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="natcad-results-${projectId}.csv"`, "Cache-Control": "private, no-store" },
    });
  }
  return NextResponse.json({ results: rows });
});
