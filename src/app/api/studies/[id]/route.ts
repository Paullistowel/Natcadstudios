import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { clientIp, handle, jsonError, zodDetails } from "@/lib/http";
import { requireStudy } from "@/lib/models/access";
import { jobDTO, materialDTO, studyDTO } from "@/lib/models/dto";
import { normaliseCriteria, parseDraftConfig, studyPatchSchema } from "@/lib/simulation/study-input";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const { study, perms } = await requireStudy(user, id);
  const jobs = await db.simulationJob.findMany({ where: { studyId: study.id }, orderBy: { queuedAt: "desc" }, include: { result: true } });
  return NextResponse.json({
    study: studyDTO(study),
    material: study.material ? materialDTO(study.material) : null,
    jobs: jobs.map((j) => {
      const d = jobDTO(j, { tail: perms.isTeam ? 2000 : 0 });
      return perms.isTeam ? d : { ...d, workerId: null };
    }),
    permissions: { canEdit: perms.canEdit },
  });
});

/** PATCH — edit the study draft or toggle clientVisible. Submitted jobs keep their immutable snapshots. */
export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  const { study } = await requireStudy(user, id, "edit");
  const parsed = studyPatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid study", zodDetails(parsed.error));
  const d = parsed.data;
  // The config is validated against the stored study's type (the type of a study never changes).
  let config: object | undefined;
  if (d.config !== undefined) {
    const c = parseDraftConfig(study.type, d.config);
    if (!c.success) return jsonError(400, "Invalid study", zodDetails(c.error).map((x) => ({ ...x, path: `config.${x.path}` })));
    config = c.data;
  }
  if (d.materialId && !(await db.material.findUnique({ where: { id: d.materialId }, select: { id: true } }))) return jsonError(400, "Unknown material");
  const criteria = d.criteria ? normaliseCriteria(d.criteria) : undefined;
  const reqIds = (criteria ?? []).map((c) => c.requirementId).filter((x): x is string => !!x);
  if (reqIds.length) {
    const n = await db.requirement.count({ where: { id: { in: reqIds }, projectId: study.revision.model.projectId ?? "__none__" } });
    if (n !== new Set(reqIds).size) return jsonError(400, "Criteria may only link to requirements of this model's project");
  }
  // Releasing a library (project-less) study makes it visible to the public on PUBLIC models: admin only.
  if (d.clientVisible !== undefined && !study.revision.model.projectId && user.role !== "ADMIN")
    return jsonError(403, "Only administrators may publish studies on library models.");
  const updated = await db.simulationStudy.update({
    where: { id: study.id },
    data: {
      name: d.name,
      materialId: d.materialId === undefined ? undefined : d.materialId,
      config,
      criteria,
      assumptions: d.assumptions === undefined ? undefined : d.assumptions || null,
      clientVisible: d.clientVisible,
    },
  });
  await audit({
    actorId: user.id,
    action: d.clientVisible !== undefined && d.clientVisible !== study.clientVisible ? (d.clientVisible ? "study.released_to_client" : "study.withdrawn_from_client") : "study.updated",
    entityType: "simulation_study",
    entityId: study.id,
    metadata: { fields: Object.keys(d) },
    ip: await clientIp(),
  });
  return NextResponse.json({ study: studyDTO(updated) });
});

/** DELETE — only studies that were never submitted (jobs are traceability records). */
export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  const { study } = await requireStudy(user, id, "edit");
  const jobs = await db.simulationJob.count({ where: { studyId: study.id } });
  if (jobs > 0) return jsonError(409, "This study has submitted jobs and is kept for traceability.");
  await db.simulationStudy.delete({ where: { id: study.id } });
  await audit({ actorId: user.id, action: "study.deleted", entityType: "simulation_study", entityId: study.id, ip: await clientIp() });
  return NextResponse.json({ ok: true });
});
