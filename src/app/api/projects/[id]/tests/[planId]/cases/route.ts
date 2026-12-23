import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBody, projectApi, route } from "@/lib/workspace/guards";
import { nextCode } from "@/lib/workspace/engineering";
import { caseSchema } from "@/lib/workspace/schemas";



export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string; planId: string }> }) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, "edit");
  const plan = await db.testPlan.findFirst({ where: { id: cuidParam(p.planId), projectId: id } });
  if (!plan) throw new HttpError(404, "Not found");
  const data = await parseBody(req, caseSchema);
  if (Boolean(data.comparator) !== (data.threshold !== null && data.threshold !== undefined)) throw new HttpError(400, "A quantitative criterion needs both a comparator and a threshold.");
  if (data.requirementId && !(await db.requirement.findFirst({ where: { id: data.requirementId, projectId: id } }))) throw new HttpError(400, "Unknown requirement");
  const existing = await db.testCase.findMany({ where: { plan: { projectId: id } }, select: { code: true } });
  const code = nextCode("TC", existing.map((c) => c.code));
  const count = await db.testCase.count({ where: { planId: plan.id } });
  const tc = await db.testCase.create({
    data: { planId: plan.id, code, title: data.title, requirementId: data.requirementId ?? null, procedure: data.procedure, acceptanceCriteria: data.acceptanceCriteria, comparator: data.comparator ?? null, threshold: data.threshold ?? null, unit: data.unit ?? null, sortOrder: count },
  });
  await audit({ actorId: user.id, action: "test_case.created", entityType: "test_case", entityId: tc.id, metadata: { projectId: id, code } });
  return ok({ id: tc.id, code, notice: `${code} created` }, 201);
});
