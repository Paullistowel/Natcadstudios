import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBodyPartial, projectApi, route } from "@/lib/workspace/guards";
import { updateRequirement } from "@/lib/workspace/records";
import { requirementSchema } from "@/lib/workspace/schemas";
import { requirementsWhere } from "@/lib/workspace/visibility";

type Ctx = { params: Promise<{ id: string; rid: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { access } = await projectApi(id);
  const requirement = await db.requirement.findFirst({ where: { AND: [requirementsWhere(access), { id: cuidParam(p.rid) }] } });
  if (!requirement) throw new HttpError(404, "Not found");
  // Revision history (from the audit log) is engineering-internal.
  const history = access.isTeam
    ? await db.auditLog.findMany({ where: { entityType: "requirement", entityId: requirement.id }, orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } } })
    : [];
  return ok({ requirement, history });
});

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user, access } = await projectApi(id, "edit");
  const input = await parseBodyPartial(req, requirementSchema);
  const r = await updateRequirement(user, access, cuidParam(p.rid), input);
  return ok({ notice: r.changed ? `${r.requirement.code} revised to rev ${r.requirement.revision}` : "No changes" });
});

/** Only DRAFT requirements can be deleted; others must be SUPERSEDED to keep traceability. */
export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, "edit");
  const r = await db.requirement.findFirst({ where: { id: cuidParam(p.rid), projectId: id } });
  if (!r) throw new HttpError(404, "Not found");
  if (r.status !== "DRAFT") throw new HttpError(409, "Only draft requirements can be deleted. Mark it SUPERSEDED instead.");
  await db.requirement.delete({ where: { id: r.id } });
  await audit({ actorId: user.id, action: "requirement.deleted", entityType: "requirement", entityId: r.id, metadata: { projectId: id, code: r.code, title: r.title } });
  return ok({ notice: `${r.code} deleted` });
});
