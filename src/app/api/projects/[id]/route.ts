import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { access } = await projectApi(id);
  const project = await db.project.findUniqueOrThrow({
    where: { id },
    select: { id: true, code: true, name: true, summary: true, status: true, industry: true, discipline: true, clientOrg: true, scope: true, startDate: true, dueDate: true, createdAt: true },
  });
  return ok({ project, access });
});

const schema = z.object({
  status: z.enum(["PLANNING", "ACTIVE", "ON_HOLD", "IN_REVIEW", "DELIVERED", "CLOSED"]).optional(),
  name: zf.str(200).optional(),
  summary: zf.optStr(5000),
  scope: zf.optStr(20000),
  clientOrg: zf.optStr(200),
  startDate: zf.date(),
  dueDate: zf.date(),
});

/** Project status / scope changes: project lead or administrator. */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { user } = await projectApi(id, "manage");
  const data = await parseBody(req, schema);
  const before = await db.project.findUniqueOrThrow({ where: { id } });
  const updated = await db.project.update({ where: { id }, data });
  const previous: Record<string, unknown> = {};
  for (const k of Object.keys(data) as (keyof typeof data)[]) if (data[k] !== undefined) previous[k] = before[k];
  await audit({ actorId: user.id, action: data.status && data.status !== before.status ? "project.status_changed" : "project.updated", entityType: "project", entityId: id, metadata: JSON.parse(JSON.stringify({ previous, next: data })) });
  if (data.status && data.status !== before.status) {
    await db.projectUpdate.create({ data: { projectId: id, authorId: user.id, title: `Status: ${updated.status.replace("_", " ").toLowerCase()}`, body: `Project status changed from ${before.status} to ${updated.status}.`, internal: false } });
  }
  return ok({ notice: "Project updated" });
});
