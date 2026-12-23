import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, requireRoleApi, route } from "@/lib/workspace/guards";
import { metricsFromJob } from "@/lib/workspace/content";

/** Pull portfolio metrics from the featured job's stored solver results (never typed by hand). */
export const POST = route(async (_req: Request, ctx: { params: Promise<{ type: string; cid: string }> }) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const p = await ctx.params;
  if (p.type !== "portfolio") throw new HttpError(404, "Not found");
  const item = await db.portfolioProject.findUnique({ where: { id: cuidParam(p.cid) } });
  if (!item) throw new HttpError(404, "Not found");
  if (!item.featuredJobId) throw new HttpError(409, "Set a featured (succeeded, public) simulation job first.");
  const metrics = await metricsFromJob(item.featuredJobId);
  await db.portfolioProject.update({ where: { id: item.id }, data: { metrics: metrics as Prisma.InputJsonValue } });
  await audit({ actorId: admin.id, action: "content.portfolio.metrics_pulled", entityType: "portfolio", entityId: item.id, metadata: { jobId: item.featuredJobId, count: metrics.length } });
  return ok({ notice: `${metrics.length} metrics pulled from job ${item.featuredJobId.slice(0, 10)}` });
});
