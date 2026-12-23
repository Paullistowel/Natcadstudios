import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";
import { memberRoleAllowed } from "@/lib/workspace/engineering";

const schema = z.object({ userId: zf.id(), role: z.enum(["LEAD", "ENGINEER", "CLIENT", "CLIENT_VIEWER"]) });

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const { user } = await projectApi(id, "manage");
  const { userId, role } = await parseBody(req, schema);
  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target || !target.active) throw new HttpError(400, "User not found or inactive.");
  if (!memberRoleAllowed(target.role, role))
    throw new HttpError(400, target.role === "CLIENT" ? "Client accounts can only be CLIENT or CLIENT_VIEWER members." : "Staff accounts can only be LEAD or ENGINEER members.");
  const existing = await db.projectMember.findUnique({ where: { projectId_userId: { projectId: id, userId } } });
  if (existing) {
    await db.projectMember.update({ where: { id: existing.id }, data: { role } });
  } else {
    await db.projectMember.create({ data: { projectId: id, userId, role } });
  }
  await audit({ actorId: user.id, action: existing ? "project.member_role_changed" : "project.member_added", entityType: "project", entityId: id, metadata: { userId, role, previousRole: existing?.role ?? null } });
  return ok({ notice: existing ? "Member role updated" : `${target.name} added as ${role}` });
});
