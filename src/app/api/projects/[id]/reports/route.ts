import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { saveBuffer } from "@/lib/storage/files";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";
import { reportsWhere } from "@/lib/workspace/visibility";
import { renderEngineeringReport } from "@/lib/workspace/report-pdf";

type Ctx = { params: Promise<{ id: string }> };

/** Reports. Clients see RELEASED reports only. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { access } = await projectApi(id);
  const reports = await db.report.findMany({ where: reportsWhere(access), orderBy: { createdAt: "desc" } });
  return ok({ reports: access.isTeam ? reports : reports.map((r) => ({ id: r.id, title: r.title, type: r.type, status: r.status, fileId: r.fileId, approvedAt: r.approvedAt, createdAt: r.createdAt })) });
});

const schema = z.object({ title: zf.str(200), jobIds: zf.ids(), checkIds: zf.ids() });

/** Generate a PDF engineering report from SUCCEEDED jobs and/or validation checks of this project (real data only). */
export const POST = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { user } = await projectApi(id, "edit");
  const { title, jobIds, checkIds } = await parseBody(req, schema);
  if (!jobIds.length && !checkIds.length) throw new HttpError(400, "Select at least one succeeded simulation job or validation check.");
  const [project, jobs, checks] = await Promise.all([
    db.project.findUniqueOrThrow({ where: { id } }),
    db.simulationJob.findMany({
      where: { id: { in: jobIds }, status: "SUCCEEDED", study: { projectId: id }, result: { isNot: null } },
      include: { result: true, study: { include: { revision: { include: { model: true } } } } },
      orderBy: { finishedAt: "asc" },
    }),
    db.validationCheck.findMany({ where: { id: { in: checkIds }, projectId: id }, include: { requirement: true }, orderBy: { createdAt: "asc" } }),
  ]);
  if (jobs.length !== new Set(jobIds).size) throw new HttpError(400, "Every selected job must be a SUCCEEDED job of this project with stored solver results.");
  if (checks.length !== new Set(checkIds).size) throw new HttpError(400, "Unknown validation check selected.");

  const report = await db.report.create({
    data: {
      projectId: id,
      title,
      type: jobs.length ? "SIMULATION" : "VALIDATION",
      status: "DRAFT",
      sources: { jobIds: jobs.map((j) => j.id), checkIds: checks.map((c) => c.id), revisionIds: [...new Set(jobs.map((j) => j.study.revisionId))] },
      createdById: user.id,
    },
  });
  try {
    const pdf = await renderEngineeringReport({ title, project, jobs, checks, generatedBy: user.name, generatedAt: new Date(), reportId: report.id });
    const file = await saveBuffer(pdf, `${project.code}-${title.replace(/[^\w-]+/g, "_").slice(0, 60)}.pdf`, { kind: "REPORT", projectId: id, uploadedById: user.id, mimeType: "application/pdf" });
    await db.report.update({ where: { id: report.id }, data: { fileId: file.id } });
    await audit({ actorId: user.id, action: "report.generated", entityType: "report", entityId: report.id, metadata: { projectId: id, jobIds, checkIds, fileId: file.id, sha256: file.sha256 } });
    return ok({ id: report.id, fileId: file.id, notice: "Report generated as DRAFT" }, 201);
  } catch (e) {
    await db.report.delete({ where: { id: report.id } }).catch(() => undefined);
    throw e;
  }
});
