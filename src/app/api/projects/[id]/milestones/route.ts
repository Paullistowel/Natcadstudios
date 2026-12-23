import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";

const schema = z.object({ title: zf.str(200), description: zf.optStr(2000), dueDate: zf.date() });

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const { user } = await projectApi(id, "edit");
  const data = await parseBody(req, schema);
  const last = await db.milestone.findFirst({ where: { projectId: id }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  const m = await db.milestone.create({ data: { projectId: id, ...data, sortOrder: (last?.sortOrder ?? -1) + 1 } });
  await audit({ actorId: user.id, action: "milestone.created", entityType: "milestone", entityId: m.id, metadata: { projectId: id, title: m.title } });
  return ok({ id: m.id, notice: "Milestone added" }, 201);
});
