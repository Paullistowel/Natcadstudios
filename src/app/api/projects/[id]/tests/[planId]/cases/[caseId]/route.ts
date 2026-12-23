import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBodyPartial, projectApi, route } from "@/lib/workspace/guards";
import { caseSchema } from "@/lib/workspace/schemas";

export const PATCH = route(async (req: Request, ctx: { params: Promise<{ id: string; planId: string; caseId: string }> }) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, "edit");
  const tc = await db.testCase.findFirst({ where: { id: cuidParam(p.caseId), planId: cuidParam(p.planId), plan: { projectId: id } } });
  if (!tc) throw new HttpError(404, "Not found");
  const data = await parseBodyPartial(req, caseSchema);
  const merged = { ...tc, ...data };
  if (Boolean(merged.comparator) !== (merged.threshold !== null && merged.threshold !== undefined)) throw new HttpError(400, "A quantitative criterion needs both a comparator and a threshold.");
  if (data.requirementId && !(await db.requirement.findFirst({ where: { id: String(data.requirementId), projectId: id } }))) throw new HttpError(400, "Unknown requirement");
  await db.testCase.update({ where: { id: tc.id }, data });
  await audit({ actorId: user.id, action: "test_case.updated", entityType: "test_case", entityId: tc.id, metadata: JSON.parse(JSON.stringify({ projectId: id, previous: { comparator: tc.comparator, threshold: tc.threshold, unit: tc.unit, acceptanceCriteria: tc.acceptanceCriteria, requirementId: tc.requirementId }, next: data })) });
  return ok({ notice: `${tc.code} updated` });
});
