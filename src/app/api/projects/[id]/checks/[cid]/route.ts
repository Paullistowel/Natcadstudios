import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBodyPartial, projectApi, route, zf } from "@/lib/workspace/guards";
import { CHECK_STATUSES } from "@/lib/workspace/engineering";

const schema = z.object({
  status: z.enum(CHECK_STATUSES),
  notes: zf.optStr(10000),
  correctiveAction: zf.optStr(10000),
  clientVisible: zf.bool(),
  requirementId: z.preprocess((v) => (v === "" ? null : v), z.string().max(64).nullable()),
  reviewed: zf.bool(),
});

/**
 * Review / annotate a check. Any review sets the reviewer. Status can only be changed on ENGINEERING_REVIEW
 * checks: solver/automated results come from the engine and test results from test records.
 */
export const PATCH = route(async (req: Request, ctx: { params: Promise<{ id: string; cid: string }> }) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, "edit");
  const c = await db.validationCheck.findFirst({ where: { id: cuidParam(p.cid), projectId: id } });
  if (!c) throw new HttpError(404, "Not found");
  const d = await parseBodyPartial(req, schema);
  if (d.status !== undefined && d.status !== c.status && c.source !== "ENGINEERING_REVIEW")
    throw new HttpError(409, c.source === "PHYSICAL_TEST" ? "Test check status follows its test record. Record a new result (with an override note) instead." : "Solver/automated check status comes from the engine and cannot be edited. Add notes or a corrective action, or add an engineering review check.");
  if (d.requirementId && !(await db.requirement.findFirst({ where: { id: d.requirementId, projectId: id } }))) throw new HttpError(400, "Unknown requirement");
  const rest = { ...d };
  delete rest.reviewed;
  const now = new Date();
  await db.validationCheck.update({
    where: { id: c.id },
    data: { ...rest, reviewerId: user.id, reviewedAt: now, ...(d.status && d.status !== c.status ? { evaluatedAt: now } : {}) },
  });
  await audit({
    actorId: user.id,
    action: "validation_check.reviewed",
    entityType: "validation_check",
    entityId: c.id,
    metadata: JSON.parse(JSON.stringify({ projectId: id, previous: { status: c.status, notes: c.notes, correctiveAction: c.correctiveAction, clientVisible: c.clientVisible, reviewerId: c.reviewerId }, next: rest })),
  });
  return ok({ notice: "Check reviewed" });
});
