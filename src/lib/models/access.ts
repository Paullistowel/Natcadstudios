import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { HttpError } from "../http";
import { canEditModel, canViewModel, getProjectAccess, type ProjectAccess } from "../auth/permissions";
import type { SessionUser } from "../auth/session";

/**
 * Authorisation helpers for models, revisions, studies, jobs and results.
 * Everything here mirrors `canViewModel` / `canEditModel` / `getProjectAccess` and adds the
 * study `clientVisible` rule. Callers return 404 for anything the user may not see.
 */

/** Prisma `where` selecting the models a user (or anonymous visitor) may see — mirrors canViewModel. */
export function modelsVisibleWhere(user: SessionUser | null): Prisma.ModelWhereInput {
  if (!user) return { visibility: "PUBLIC" };
  if (user.role === "ADMIN") return {};
  if (user.role === "ENGINEER") {
    return {
      OR: [
        { visibility: "PUBLIC" },
        { projectId: null },
        { project: { members: { some: { userId: user.id, role: { in: ["LEAD", "ENGINEER"] } } } } },
        { visibility: "PROJECT", project: { members: { some: { userId: user.id } } } },
      ],
    };
  }
  // CLIENT accounts never gain team access (see getProjectAccess), so PRIVATE models are excluded.
  return {
    OR: [{ visibility: "PUBLIC" }, { visibility: "PROJECT", project: { members: { some: { userId: user.id } } } }],
  };
}

export type ModelPerms = { canView: boolean; canEdit: boolean; isTeam: boolean; access: ProjectAccess | null };

export async function modelPerms(user: SessionUser | null, model: { visibility: string; projectId: string | null }): Promise<ModelPerms> {
  const canView = await canViewModel(user, model);
  if (!user || !canView) return { canView, canEdit: false, isTeam: false, access: null };
  const access = model.projectId ? await getProjectAccess(user, model.projectId) : null;
  const canEdit = await canEditModel(user, model);
  const isTeam = user.role === "ADMIN" || (model.projectId ? Boolean(access?.isTeam) : user.role === "ENGINEER");
  return { canView, canEdit, isTeam, access };
}

/** Load a model by id or slug, throwing 404 unless the user may view it. */
export async function requireModel(user: SessionUser | null, idOrSlug: string, need: "view" | "edit" = "view") {
  const model = await db.model.findFirst({ where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] } });
  if (!model) throw new HttpError(404, "Model not found");
  const perms = await modelPerms(user, model);
  if (!perms.canView) throw new HttpError(404, "Model not found");
  if (need === "edit" && !perms.canEdit) throw new HttpError(403, "Insufficient permissions");
  return { model, perms };
}

export async function requireRevision(user: SessionUser | null, revisionId: string, need: "view" | "edit" = "view") {
  const revision = await db.modelRevision.findUnique({ where: { id: revisionId }, include: { model: true } });
  if (!revision) throw new HttpError(404, "Revision not found");
  const perms = await modelPerms(user, revision.model);
  if (!perms.canView) throw new HttpError(404, "Revision not found");
  if (need === "edit" && !perms.canEdit) throw new HttpError(403, "Insufficient permissions");
  return { revision, perms };
}

/**
 * Study visibility.
 *  - Team (admin / project lead+engineer / engineers for library models): all studies of models they can see.
 *  - Clients on a project: only `clientVisible` studies of models they can see.
 *  - Anonymous / non-members: only explicitly released (`clientVisible`) studies on PUBLIC models.
 *    Drafts and internal studies on public demos stay with the team.
 */
export function canSeeStudy(
  user: SessionUser | null,
  perms: ModelPerms,
  study: { clientVisible: boolean; projectId: string | null },
  model: { visibility: string },
): boolean {
  if (!perms.canView) return false;
  if (perms.isTeam) return true;
  if (user && study.projectId && perms.access) return study.clientVisible;
  if (model.visibility === "PUBLIC") return study.clientVisible;
  return false;
}

/** Prisma `where` fragment for studies the user may see on a given model (pair with canSeeStudy). */
export function studiesVisibleWhere(user: SessionUser | null, perms: ModelPerms, model: { visibility: string }): Prisma.SimulationStudyWhereInput {
  if (perms.isTeam) return {};
  if (user && perms.access) return { clientVisible: true };
  if (model.visibility === "PUBLIC") return { clientVisible: true };
  return { id: "__none__" };
}

export async function requireStudy(user: SessionUser | null, studyId: string, need: "view" | "edit" = "view") {
  const study = await db.simulationStudy.findUnique({
    where: { id: studyId },
    include: { revision: { include: { model: true } }, material: true },
  });
  if (!study) throw new HttpError(404, "Study not found");
  const perms = await modelPerms(user, study.revision.model);
  if (!canSeeStudy(user, perms, study, study.revision.model)) throw new HttpError(404, "Study not found");
  if (need === "edit" && !perms.canEdit) throw new HttpError(403, "Insufficient permissions");
  return { study, perms };
}

export async function requireJob(user: SessionUser | null, jobId: string, need: "view" | "edit" = "view") {
  const job = await db.simulationJob.findUnique({
    where: { id: jobId },
    include: { study: { include: { revision: { include: { model: true } } } }, result: true },
  });
  if (!job) throw new HttpError(404, "Job not found");
  const perms = await modelPerms(user, job.study.revision.model);
  if (!canSeeStudy(user, perms, job.study, job.study.revision.model)) throw new HttpError(404, "Job not found");
  if (need === "edit" && !perms.canEdit) throw new HttpError(403, "Insufficient permissions");
  return { job, perms };
}

/** Study `where` for a whole project tab (clients only see released studies). */
export function projectStudiesWhere(access: ProjectAccess, projectId: string): Prisma.SimulationStudyWhereInput {
  const base: Prisma.SimulationStudyWhereInput = {
    OR: [{ projectId }, { revision: { model: { projectId } } }],
  };
  if (access.isTeam) return base;
  return { AND: [base, { clientVisible: true }, { revision: { model: { visibility: { in: ["PROJECT", "PUBLIC"] } } } }] };
}

/** Model `where` for a project tab (clients do not see PRIVATE models). */
export function projectModelsWhere(access: ProjectAccess, projectId: string): Prisma.ModelWhereInput {
  if (access.isTeam) return { projectId };
  return { projectId, visibility: { in: ["PROJECT", "PUBLIC"] } };
}
