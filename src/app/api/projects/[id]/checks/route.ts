import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";
import { checksWhere } from "@/lib/workspace/visibility";
import { CHECK_CATEGORIES, CHECK_STATUSES } from "@/lib/workspace/engineering";
import { comparator } from "@/lib/workspace/schemas";

type Ctx = { params: Promise<{ id: string }> };



/** Validation checks (filters: status, source, category, requirementId). Clients see clientVisible checks only. */
export const GET = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { access } = await projectApi(id);
  const sp = new URL(req.url).searchParams;
  const and: Prisma.ValidationCheckWhereInput[] = [checksWhere(access)];
  const status = sp.get("status");
  if (status && (CHECK_STATUSES as readonly string[]).includes(status)) and.push({ status: status as (typeof CHECK_STATUSES)[number] });
  if (sp.get("source")) and.push({ source: sp.get("source")! });
  if (sp.get("category")) and.push({ category: sp.get("category")! });
  if (sp.get("requirementId")) and.push({ requirementId: sp.get("requirementId")! });
  const checks = await db.validationCheck.findMany({ where: { AND: and }, orderBy: [{ createdAt: "desc" }], include: { requirement: { select: { code: true, title: true } } } });
  return ok({ checks });
});

const schema = z.object({
  name: zf.str(200),
  requirementId: z.preprocess((v) => (v === "" ? null : v), z.string().max(64).nullable()).optional(),
  category: z.enum(CHECK_CATEGORIES),
  status: z.enum(CHECK_STATUSES),
  measuredValue: zf.num(),
  threshold: zf.num(),
  comparator,
  unit: zf.optStr(30),
  evidence: zf.optStr(10000),
  notes: zf.optStr(10000),
  correctiveAction: zf.optStr(10000),
  clientVisible: zf.bool(),
});

/** Add an ENGINEERING_REVIEW check (human judgement, attributed to the reviewer). */
export const POST = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { user } = await projectApi(id, "edit");
  const d = await parseBody(req, schema);
  if (d.requirementId && !(await db.requirement.findFirst({ where: { id: d.requirementId, projectId: id } }))) throw new HttpError(400, "Unknown requirement");
  const now = new Date();
  const c = await db.validationCheck.create({
    data: {
      projectId: id,
      requirementId: d.requirementId ?? null,
      name: d.name,
      category: d.category,
      source: "ENGINEERING_REVIEW",
      status: d.status,
      measuredValue: d.measuredValue ?? null,
      threshold: d.threshold ?? null,
      comparator: d.comparator ?? null,
      unit: d.unit ?? null,
      evidence: d.evidence ?? null,
      evidenceRef: { type: "REVIEW", reviewerId: user.id },
      notes: d.notes ?? null,
      correctiveAction: d.correctiveAction ?? null,
      clientVisible: d.clientVisible,
      reviewerId: user.id,
      reviewedAt: now,
      evaluatedAt: d.status === "NOT_EVALUATED" ? null : now,
    },
  });
  await audit({ actorId: user.id, action: "validation_check.created", entityType: "validation_check", entityId: c.id, metadata: { projectId: id, source: "ENGINEERING_REVIEW", status: c.status } });
  return ok({ id: c.id, notice: "Engineering review check added" }, 201);
});
