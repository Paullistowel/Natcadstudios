import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { audit } from "@/lib/audit";
import { clientIp, handle, jsonError, zodDetails } from "@/lib/http";
import { projectStudiesWhere, requireModel, requireRevision, studiesVisibleWhere } from "@/lib/models/access";
import { jobDTO, studyDTO } from "@/lib/models/dto";
import { normaliseCriteria, studyInputSchema } from "@/lib/simulation/study-input";

/** GET /api/studies?modelId= | ?revisionId= | ?projectId= — studies the caller may see, with their jobs. */
export const GET = handle(async (req: Request) => {
  const user = await getCurrentUser();
  const sp = new URL(req.url).searchParams;
  let where: Prisma.SimulationStudyWhereInput;
  const isTeamView = { value: false };
  if (sp.get("projectId")) {
    const u = await requireUser();
    const access = await requireProjectAccess(u, sp.get("projectId")!);
    where = projectStudiesWhere(access, access.projectId);
    isTeamView.value = access.isTeam;
  } else if (sp.get("revisionId")) {
    const { revision, perms } = await requireRevision(user, sp.get("revisionId")!);
    where = { AND: [{ revisionId: revision.id }, studiesVisibleWhere(user, perms, revision.model)] };
    isTeamView.value = perms.isTeam;
  } else if (sp.get("modelId")) {
    const { model, perms } = await requireModel(user, sp.get("modelId")!);
    where = { AND: [{ revision: { modelId: model.id } }, studiesVisibleWhere(user, perms, model)] };
    isTeamView.value = perms.isTeam;
  } else {
    return jsonError(400, "Provide projectId, modelId or revisionId");
  }
  const studies = await db.simulationStudy.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: { jobs: { orderBy: { queuedAt: "desc" }, include: { result: true } }, material: { select: { id: true, name: true } }, revision: { select: { id: true, revision: true, modelId: true } } },
  });
  return NextResponse.json({
    studies: studies.map((s) => ({
      ...studyDTO(s),
      material: s.material,
      revision: s.revision,
      jobs: s.jobs.map((j) => {
        const d = jobDTO(j, { tail: 0 });
        return isTeamView.value ? d : { ...d, workerId: null };
      }),
    })),
  });
});

/** POST /api/studies — create a study (draft) on a revision the caller can edit. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const parsed = studyInputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid study", zodDetails(parsed.error));
  const d = parsed.data;
  const { revision } = await requireRevision(user, d.revisionId, "edit");
  if (d.materialId && !(await db.material.findUnique({ where: { id: d.materialId }, select: { id: true } }))) return jsonError(400, "Unknown material");
  const criteria = normaliseCriteria(d.criteria);
  const reqIds = criteria.map((c) => c.requirementId).filter((x): x is string => !!x);
  if (reqIds.length) {
    const n = await db.requirement.count({ where: { id: { in: reqIds }, projectId: revision.model.projectId ?? "__none__" } });
    if (n !== new Set(reqIds).size) return jsonError(400, "Criteria may only link to requirements of this model's project");
  }
  const study = await db.simulationStudy.create({
    data: {
      projectId: revision.model.projectId,
      revisionId: revision.id,
      name: d.name,
      type: d.type,
      materialId: d.materialId,
      config: d.config,
      criteria,
      assumptions: d.assumptions,
      clientVisible: false,
      createdById: user.id,
    },
  });
  await audit({ actorId: user.id, action: "study.created", entityType: "simulation_study", entityId: study.id, metadata: { revisionId: revision.id, name: study.name }, ip: await clientIp() });
  return NextResponse.json({ study: studyDTO(study) }, { status: 201 });
});
