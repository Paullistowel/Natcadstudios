import "server-only";
import { db } from "../db";
import type { ProjectAccess } from "../auth/permissions";
import { buildTraceability } from "./engineering";
import { checksWhere, requirementsWhere, testPlansWhere } from "./visibility";

/** Traceability matrix for a project, filtered to what the viewer may see. */
export async function loadTraceability(access: ProjectAccess) {
  const [requirements, checks, cases] = await Promise.all([
    db.requirement.findMany({
      where: { AND: [requirementsWhere(access), { status: { not: "SUPERSEDED" } }] },
      orderBy: { code: "asc" },
      select: { id: true, code: true, title: true, status: true, priority: true },
    }),
    db.validationCheck.findMany({ where: checksWhere(access), select: { id: true, name: true, requirementId: true, source: true, status: true } }),
    db.testCase.findMany({
      where: { plan: testPlansWhere(access), requirementId: { not: null } },
      select: { id: true, code: true, title: true, requirementId: true, _count: { select: { records: true } } },
    }),
  ]);
  return buildTraceability(
    requirements,
    checks,
    cases.map((c) => ({ id: c.id, code: c.code, title: c.title, requirementId: c.requirementId, hasRecord: c._count.records > 0 })),
  );
}

/** Active client contacts of a project (for release notifications). */
export async function clientContacts(projectId: string) {
  const members = await db.projectMember.findMany({
    where: { projectId, role: { in: ["CLIENT", "CLIENT_VIEWER"] }, user: { active: true, role: "CLIENT" } },
    select: { user: { select: { email: true, name: true } } },
  });
  return members.map((m) => m.user);
}
