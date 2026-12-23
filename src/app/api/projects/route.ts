import { db } from "@/lib/db";
import { visibleProjectsWhere } from "@/lib/auth/permissions";
import { ok, requireSignedIn, route } from "@/lib/workspace/guards";

/** Projects visible to the current user (admin: all; others: memberships). */
export const GET = route(async () => {
  const user = await requireSignedIn();
  const projects = await db.project.findMany({
    where: visibleProjectsWhere(user),
    orderBy: { createdAt: "desc" },
    select: { id: true, code: true, name: true, status: true, clientOrg: true, industry: true, dueDate: true, createdAt: true },
  });
  return ok({ projects });
});
