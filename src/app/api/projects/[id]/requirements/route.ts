import { db } from "@/lib/db";
import { cuidParam, ok, parseBody, projectApi, route } from "@/lib/workspace/guards";
import { createRequirement } from "@/lib/workspace/records";
import { requirementSchema } from "@/lib/workspace/schemas";
import { requirementsWhere } from "@/lib/workspace/visibility";

type Ctx = { params: Promise<{ id: string }> };

/** Clients receive ACTIVE requirements only. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { access } = await projectApi(id);
  const requirements = await db.requirement.findMany({ where: requirementsWhere(access), orderBy: { code: "asc" } });
  return ok({ requirements });
});

export const POST = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { user, access } = await projectApi(id, "edit");
  const input = await parseBody(req, requirementSchema);
  const r = await createRequirement(user, access, {
    ...input,
    description: input.description ?? null,
    metric: input.metric ?? null,
    comparator: input.comparator ?? null,
    threshold: input.threshold ?? null,
    unit: input.unit ?? null,
    acceptanceCriteria: input.acceptanceCriteria ?? null,
  });
  return ok({ id: r.id, code: r.code, notice: `${r.code} created` }, 201);
});
