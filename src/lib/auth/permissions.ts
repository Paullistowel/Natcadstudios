import "server-only";
import type { ProjectRole } from "@prisma/client";
import { db } from "../db";
import { HttpError } from "../http";
import type { SessionUser } from "./session";

/**
 * Central authorisation rules. Every server-side read/write of project-scoped data goes through here.
 *
 *  ADMIN    – full access to everything.
 *  ENGINEER – enquiries assigned to them (or unassigned NEW ones for triage); projects where they are LEAD/ENGINEER.
 *  CLIENT   – only projects where they are CLIENT/CLIENT_VIEWER, and within those only client-visible content.
 */

export type ProjectAccess = {
  projectId: string;
  role: ProjectRole | "ADMIN";
  /** Engineering team (admin, lead, engineer) — may see internal notes and unreleased work. */
  isTeam: boolean;
  /** May modify engineering content (models, studies, tests, checks). */
  canEdit: boolean;
  /** May release deliverables / reports to the client and change project status. */
  canManage: boolean;
  /** Client contact who may post messages (not CLIENT_VIEWER). */
  canMessage: boolean;
};

export async function getProjectAccess(user: SessionUser, projectId: string): Promise<ProjectAccess | null> {
  if (user.role === "ADMIN") {
    const exists = await db.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!exists) return null;
    return { projectId, role: "ADMIN", isTeam: true, canEdit: true, canManage: true, canMessage: true };
  }
  const m = await db.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: user.id } } });
  if (!m) return null;
  const staffRole = m.role === "LEAD" || m.role === "ENGINEER";
  // A CLIENT-role account can never gain team access, even if mis-assigned a team project role.
  const isTeam = staffRole && user.role !== "CLIENT";
  return {
    projectId,
    role: m.role,
    isTeam,
    canEdit: isTeam,
    canManage: isTeam && m.role === "LEAD",
    canMessage: m.role !== "CLIENT_VIEWER",
  };
}

export async function requireProjectAccess(
  user: SessionUser,
  projectId: string,
  need: "view" | "edit" | "manage" = "view",
): Promise<ProjectAccess> {
  const access = await getProjectAccess(user, projectId);
  // 404 rather than 403 so project existence is not leaked to unauthorised users.
  if (!access) throw new HttpError(404, "Project not found");
  if (need === "edit" && !access.canEdit) throw new HttpError(403, "Insufficient permissions");
  if (need === "manage" && !access.canManage) throw new HttpError(403, "Insufficient permissions");
  return access;
}

/** Prisma `where` fragment selecting the projects a user may see. */
export function visibleProjectsWhere(user: SessionUser) {
  if (user.role === "ADMIN") return {};
  return { members: { some: { userId: user.id } } };
}

export async function canViewEnquiry(user: SessionUser, enquiry: { assigneeId: string | null; status: string }) {
  if (user.role === "ADMIN") return true;
  if (user.role === "ENGINEER") return enquiry.assigneeId === user.id || (enquiry.assigneeId === null && enquiry.status === "NEW");
  return false;
}

export function enquiriesWhere(user: SessionUser) {
  if (user.role === "ADMIN") return {};
  if (user.role === "ENGINEER") return { OR: [{ assigneeId: user.id }, { assigneeId: null, status: "NEW" as const }] };
  return { id: "__none__" };
}

/**
 * Model visibility:
 *  PUBLIC  – anyone (portfolio demos)
 *  PROJECT – members of the owning project (incl. clients)
 *  PRIVATE – engineering team of the owning project (or staff, for library models without a project)
 */
export async function canViewModel(
  user: SessionUser | null,
  model: { visibility: string; projectId: string | null },
): Promise<boolean> {
  if (model.visibility === "PUBLIC") return true;
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (!model.projectId) return user.role === "ENGINEER";
  const access = await getProjectAccess(user, model.projectId);
  if (!access) return false;
  return model.visibility === "PROJECT" ? true : access.isTeam;
}

export async function canEditModel(user: SessionUser, model: { projectId: string | null; visibility?: string }) {
  if (user.role === "ADMIN") return true;
  if (user.role !== "ENGINEER") return false;
  // Public (portfolio/demo) assets are curated by admins only.
  if (model.visibility === "PUBLIC") return false;
  if (!model.projectId) return true;
  const access = await getProjectAccess(user, model.projectId);
  return Boolean(access?.canEdit);
}
