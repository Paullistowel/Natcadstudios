import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, projectApi, route } from "@/lib/workspace/guards";

export const DELETE = route(async (_req: Request, ctx: { params: Promise<{ id: string; mid: string }> }) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, "manage");
  const m = await db.projectMember.findFirst({ where: { id: cuidParam(p.mid), projectId: id }, include: { user: { select: { name: true } } } });
  if (!m) throw new HttpError(404, "Not found");
  if (m.role === "LEAD") {
    const leads = await db.projectMember.count({ where: { projectId: id, role: "LEAD" } });
    if (leads <= 1) throw new HttpError(409, "A project must keep at least one lead. Add another lead first.");
  }
  await db.projectMember.delete({ where: { id: m.id } });
  await audit({ actorId: user.id, action: "project.member_removed", entityType: "project", entityId: id, metadata: { userId: m.userId, role: m.role } });
  return ok({ notice: `${m.user.name} removed` });
});
