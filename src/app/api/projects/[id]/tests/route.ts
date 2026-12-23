import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { cuidParam, ok, parseBody, projectApi, route } from "@/lib/workspace/guards";
import { planSchema } from "@/lib/workspace/schemas";
import { testPlansWhere } from "@/lib/workspace/visibility";

type Ctx = { params: Promise<{ id: string }> };

/** Test plans with cases and records. Clients see client-visible plans only. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { access } = await projectApi(id);
  const plans = await db.testPlan.findMany({
    where: testPlansWhere(access),
    orderBy: { createdAt: "asc" },
    include: { cases: { orderBy: { code: "asc" }, include: { records: { orderBy: { performedAt: "desc" } }, requirement: { select: { code: true } } } } },
  });
  return ok({ plans });
});



export const POST = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { user } = await projectApi(id, "edit");
  const data = await parseBody(req, planSchema);
  const plan = await db.testPlan.create({ data: { projectId: id, ...data, createdById: user.id } });
  await audit({ actorId: user.id, action: "test_plan.created", entityType: "test_plan", entityId: plan.id, metadata: { projectId: id, title: plan.title } });
  return ok({ id: plan.id, notice: "Test plan created" }, 201);
});
