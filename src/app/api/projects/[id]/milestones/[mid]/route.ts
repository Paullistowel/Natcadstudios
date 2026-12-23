import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";

type Ctx = { params: Promise<{ id: string; mid: string }> };
const schema = z.object({
  title: zf.str(200).optional(),
  description: zf.optStr(2000),
  dueDate: zf.date(),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETE", "BLOCKED"]).optional(),
  sortOrder: zf.int(0, 1000),
});

async function load(ctx: Ctx, need: "edit") {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, need);
  const m = await db.milestone.findFirst({ where: { id: cuidParam(p.mid), projectId: id } });
  if (!m) throw new HttpError(404, "Not found");
  return { user, m, id };
}

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const { user, m, id } = await load(ctx, "edit");
  const data = await parseBody(req, schema);
  const { sortOrder, ...rest } = data;
  const completedAt = data.status === undefined ? undefined : data.status === "COMPLETE" ? (m.completedAt ?? new Date()) : null;
  await db.milestone.update({ where: { id: m.id }, data: { ...rest, ...(sortOrder != null ? { sortOrder } : {}), completedAt } });
  await audit({ actorId: user.id, action: "milestone.updated", entityType: "milestone", entityId: m.id, metadata: JSON.parse(JSON.stringify({ projectId: id, previous: { title: m.title, status: m.status, dueDate: m.dueDate }, next: data })) });
  return ok({ notice: "Milestone updated" });
});

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const { user, m, id } = await load(ctx, "edit");
  await db.milestone.delete({ where: { id: m.id } });
  await audit({ actorId: user.id, action: "milestone.deleted", entityType: "milestone", entityId: m.id, metadata: { projectId: id, title: m.title } });
  return ok({ notice: "Milestone deleted" });
});
