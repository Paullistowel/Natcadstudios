import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBodyPartial, projectApi, route } from "@/lib/workspace/guards";
import { planSchema } from "@/lib/workspace/schemas";

export const PATCH = route(async (req: Request, ctx: { params: Promise<{ id: string; planId: string }> }) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, "edit");
  const plan = await db.testPlan.findFirst({ where: { id: cuidParam(p.planId), projectId: id } });
  if (!plan) throw new HttpError(404, "Not found");
  const data = await parseBodyPartial(req, planSchema);
  await db.testPlan.update({ where: { id: plan.id }, data });
  await audit({ actorId: user.id, action: "test_plan.updated", entityType: "test_plan", entityId: plan.id, metadata: JSON.parse(JSON.stringify({ projectId: id, previous: { status: plan.status, clientVisible: plan.clientVisible, title: plan.title }, next: data })) });
  return ok({ notice: "Test plan updated" });
});
