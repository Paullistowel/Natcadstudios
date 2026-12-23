/**
 * Prisma `where` fragments that implement what a project member may see.
 * Pages AND route handlers use these, so the client filter is enforced on the server in one place.
 * `access.isTeam` comes from getProjectAccess() (permissions.ts).
 */
import type { Prisma } from "@prisma/client";

type Access = { projectId: string; isTeam: boolean };

export function messagesWhere(a: Access): Prisma.MessageWhereInput {
  return a.isTeam ? { projectId: a.projectId } : { projectId: a.projectId, internal: false };
}

export function updatesWhere(a: Access): Prisma.ProjectUpdateWhereInput {
  return a.isTeam ? { projectId: a.projectId } : { projectId: a.projectId, internal: false };
}

export function deliverablesWhere(a: Access): Prisma.DeliverableWhereInput {
  return a.isTeam ? { projectId: a.projectId } : { projectId: a.projectId, released: true };
}

export function reportsWhere(a: Access): Prisma.ReportWhereInput {
  return a.isTeam ? { projectId: a.projectId } : { projectId: a.projectId, status: "RELEASED" };
}

export function requirementsWhere(a: Access): Prisma.RequirementWhereInput {
  return a.isTeam ? { projectId: a.projectId } : { projectId: a.projectId, status: "ACTIVE" };
}

export function testPlansWhere(a: Access): Prisma.TestPlanWhereInput {
  return a.isTeam ? { projectId: a.projectId } : { projectId: a.projectId, clientVisible: true };
}

export function checksWhere(a: Access): Prisma.ValidationCheckWhereInput {
  return a.isTeam ? { projectId: a.projectId } : { projectId: a.projectId, clientVisible: true };
}

export function studiesWhere(a: Access): Prisma.SimulationStudyWhereInput {
  return a.isTeam ? { projectId: a.projectId } : { projectId: a.projectId, clientVisible: true };
}

/** Client view of an enquiry: own enquiries only (linked account, or the verified account email). */
export function clientEnquiriesWhere(user: { id: string; email: string }): Prisma.EnquiryWhereInput {
  return { OR: [{ clientUserId: user.id }, { email: { equals: user.email, mode: "insensitive" } }] };
}

/** Enquiry timeline events a client may see. */
export const CLIENT_EVENT_WHERE: Prisma.EnquiryEventWhereInput = { internal: false };

/** Quotation fields a client may see — never the internal cost estimate or margin. */
export const CLIENT_QUOTATION_SELECT = {
  id: true,
  version: true,
  status: true,
  currency: true,
  lineItems: true,
  totalMinor: true,
  timelineWeeks: true,
  scope: true,
  assumptions: true,
  exclusions: true,
  validUntil: true,
  sentAt: true,
  respondedAt: true,
} satisfies Prisma.QuotationSelect;

/** Quotation statuses a client may see (drafts stay internal). */
export const CLIENT_QUOTATION_STATUSES = ["SENT", "ACCEPTED", "REJECTED"] as const;

/** Simulation jobs a staff user may monitor: admin all; engineers their projects' jobs plus project-less (library/demo) jobs. */
export function staffJobsWhere(user: { id: string; role: string }): Prisma.SimulationJobWhereInput {
  if (user.role === "ADMIN") return {};
  if (user.role !== "ENGINEER") return { id: "__none__" };
  return { study: { OR: [{ projectId: null }, { project: { members: { some: { userId: user.id, role: { in: ["LEAD", "ENGINEER"] } } } } }] } };
}

/** Projects where the user is on the engineering team (admin: all). */
export function teamProjectsWhere(user: { id: string; role: string }): Prisma.ProjectWhereInput {
  if (user.role === "ADMIN") return {};
  if (user.role !== "ENGINEER") return { id: "__none__" };
  return { members: { some: { userId: user.id, role: { in: ["LEAD", "ENGINEER"] } } } };
}
