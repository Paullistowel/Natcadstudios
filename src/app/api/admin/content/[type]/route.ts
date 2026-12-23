import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { ok, parseBody, requireRoleApi, route } from "@/lib/workspace/guards";
import { industrySchema, portfolioProblems, portfolioSchema, serviceSchema } from "@/lib/workspace/content";

type Ctx = { params: Promise<{ type: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  await requireRoleApi(["ADMIN"]);
  const { type } = await ctx.params;
  if (type === "services") return ok({ items: await db.service.findMany({ orderBy: { sortOrder: "asc" } }) });
  if (type === "industries") return ok({ items: await db.industry.findMany({ orderBy: { sortOrder: "asc" } }) });
  if (type === "portfolio") return ok({ items: await db.portfolioProject.findMany({ orderBy: { sortOrder: "asc" } }) });
  throw new HttpError(404, "Not found");
});

export const POST = route(async (req: Request, ctx: Ctx) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const { type } = await ctx.params;
  let created: { id: string; slug: string };
  try {
    if (type === "services") created = await db.service.create({ data: await parseBody(req, serviceSchema) });
    else if (type === "industries") created = await db.industry.create({ data: await parseBody(req, industrySchema) });
    else if (type === "portfolio") {
      const d = await parseBody(req, portfolioSchema);
      const problems = await portfolioProblems(d);
      if (problems.length) throw new HttpError(409, problems.join(" "));
      created = await db.portfolioProject.create({ data: { ...d, publishedAt: d.published ? new Date() : null } as Prisma.PortfolioProjectUncheckedCreateInput });
    } else throw new HttpError(404, "Not found");
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new HttpError(409, "That slug is already in use.");
    throw e;
  }
  await audit({ actorId: admin.id, action: `content.${type}.created`, entityType: type, entityId: created.id, metadata: { slug: created.slug } });
  return ok({ id: created.id, notice: "Created" }, 201);
});
