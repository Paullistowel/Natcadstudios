import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";
import { updatesWhere } from "@/lib/workspace/visibility";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { access } = await projectApi(id);
  const updates = await db.projectUpdate.findMany({ where: updatesWhere(access), orderBy: { createdAt: "desc" } });
  return ok({ updates });
});

const schema = z.object({ title: zf.str(200), body: zf.str(10000), internal: zf.bool() });

export const POST = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { user } = await projectApi(id, "edit");
  const data = await parseBody(req, schema);
  const u = await db.projectUpdate.create({ data: { projectId: id, authorId: user.id, ...data } });
  await audit({ actorId: user.id, action: "project.update_posted", entityType: "project", entityId: id, metadata: { updateId: u.id, internal: data.internal } });
  return ok({ id: u.id, notice: data.internal ? "Internal update posted" : "Update posted (visible to the client)" }, 201);
});
