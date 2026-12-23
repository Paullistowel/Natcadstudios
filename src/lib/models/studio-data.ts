import "server-only";
import type { Model } from "@prisma/client";
import { db } from "../db";
import type { SessionUser } from "../auth/session";
import { modelPerms, studiesVisibleWhere } from "./access";
import { jobDTO, materialDTO, modelDTO, revisionDTO, studyDTO } from "./dto";
import type { Mode, StudioCheck, StudioData, StudioTestPlan } from "@/components/studio/data";
import { MODES } from "@/components/studio/data";

/** Assemble everything the Studio needs for one model, applying every visibility rule server-side. */
export async function loadStudioData(
  user: SessionUser | null,
  model: Model,
  search: { rev?: string; mode?: string; job?: string },
): Promise<StudioData | null> {
  const perms = await modelPerms(user, model);
  if (!perms.canView) return null;

  const [revisions, studies, materials, heartbeat, project] = await Promise.all([
    db.modelRevision.findMany({ where: { modelId: model.id }, orderBy: { revision: "desc" } }),
    db.simulationStudy.findMany({
      where: { AND: [{ revision: { modelId: model.id } }, studiesVisibleWhere(user, perms, model)] },
      orderBy: { updatedAt: "desc" },
      include: { material: { select: { name: true } }, jobs: { orderBy: { queuedAt: "desc" }, include: { result: true } } },
    }),
    db.material.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }),
    db.workerHeartbeat.findFirst({ orderBy: { lastSeenAt: "desc" } }),
    // The project is only identified to its members.
    model.projectId && perms.access ? db.project.findUnique({ where: { id: model.projectId }, select: { id: true, code: true, name: true } }) : null,
  ]);

  const requirements =
    model.projectId && perms.access
      ? await db.requirement.findMany({
          where: perms.isTeam ? { projectId: model.projectId } : { projectId: model.projectId, status: "ACTIVE" },
          orderBy: { code: "asc" },
          select: { id: true, code: true, title: true, metric: true, comparator: true, threshold: true, unit: true },
        })
      : [];

  let testPlans: StudioTestPlan[] | null = null;
  let checks: StudioCheck[] | null = null;
  if (model.projectId && perms.access) {
    const clientOnly = !perms.access.isTeam;
    const plans = await db.testPlan.findMany({
      where: clientOnly ? { projectId: model.projectId, clientVisible: true } : { projectId: model.projectId },
      orderBy: { createdAt: "asc" },
      include: {
        cases: {
          orderBy: { sortOrder: "asc" },
          include: { requirement: { select: { code: true } }, records: { orderBy: { performedAt: "desc" } } },
        },
      },
    });
    testPlans = plans.map((p) => ({
      id: p.id,
      title: p.title,
      status: p.status,
      objective: p.objective,
      method: p.method,
      clientVisible: p.clientVisible,
      cases: p.cases.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        acceptanceCriteria: c.acceptanceCriteria,
        requirement: c.requirement?.code ?? null,
        latest: c.records[0]
          ? { result: c.records[0].result, measuredValue: c.records[0].measuredValue, unit: c.records[0].unit, performedAt: c.records[0].performedAt.toISOString() }
          : null,
        recordCount: c.records.length,
      })),
    }));
    const relatedIds = new Set<string>([...revisions.map((r) => r.id), ...studies.flatMap((s) => [s.id, ...s.jobs.map((j) => j.id)])]);
    const rows = await db.validationCheck.findMany({
      where: clientOnly ? { projectId: model.projectId, clientVisible: true } : { projectId: model.projectId },
      orderBy: { createdAt: "asc" },
      include: { requirement: { select: { code: true } } },
    });
    checks = rows.map((c) => {
      const ref = c.evidenceRef && typeof c.evidenceRef === "object" && !Array.isArray(c.evidenceRef) ? (c.evidenceRef as { id?: unknown }) : null;
      return {
        id: c.id,
        name: c.name,
        category: c.category,
        source: c.source,
        status: c.status,
        requirement: c.requirement?.code ?? null,
        measuredValue: c.measuredValue,
        threshold: c.threshold,
        comparator: c.comparator,
        unit: c.unit,
        evidence: c.evidence,
        evaluatedAt: c.evaluatedAt?.toISOString() ?? null,
        related: typeof ref?.id === "string" && relatedIds.has(ref.id),
        clientVisible: c.clientVisible,
      };
    });
  }

  const online = !!heartbeat && Date.now() - heartbeat.lastSeenAt.getTime() < 120_000;
  const capabilities = heartbeat?.capabilities && typeof heartbeat.capabilities === "object" && !Array.isArray(heartbeat.capabilities) ? (heartbeat.capabilities as Record<string, unknown>) : null;
  const revNum = search.rev && /^\d+$/.test(search.rev) ? Number(search.rev) : null;
  const mode = search.mode && (MODES as readonly string[]).includes(search.mode.toUpperCase()) ? (search.mode.toUpperCase() as Mode) : null;

  return {
    model: modelDTO(model),
    project,
    revisions: revisions.map((r) => revisionDTO(r, { includeLog: perms.isTeam })),
    studies: studies.map((s) => ({
      ...studyDTO(s),
      materialName: s.material?.name ?? null,
      jobs: s.jobs.map((j) => {
        const d = jobDTO(j, { tail: perms.isTeam ? 4000 : 0 });
        return perms.isTeam ? d : { ...d, workerId: null, logTail: "", logLength: 0 };
      }),
    })),
    materials: materials.map(materialDTO),
    requirements,
    testPlans,
    checks,
    user: user ? { id: user.id, name: user.name, role: user.role } : null,
    perms: { canEdit: perms.canEdit, isTeam: perms.isTeam, projectMember: !!perms.access },
    worker: { online, lastSeenAt: heartbeat?.lastSeenAt.toISOString() ?? null, capabilities: perms.isTeam ? capabilities : capabilities ? { studyTypes: capabilities.studyTypes, analysis: capabilities.analysis, mesher: capabilities.mesher } : null },
    initial: { rev: revNum, mode, job: search.job && /^[a-z0-9]{8,40}$/i.test(search.job) ? search.job : null },
  };
}
