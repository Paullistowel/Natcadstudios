import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBodyPartial, requireRoleApi, route } from "@/lib/workspace/guards";
import { industrySchema, portfolioProblems, portfolioSchema, serviceSchema } from "@/lib/workspace/content";

type Ctx = { params: Promise<{ type: string; cid: string }> };

/** Update content (partial; also used for publish toggles). */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const p = await ctx.params;
  const id = cuidParam(p.cid);
  let previous: unknown;
  try {
    if (p.type === "services") {
      const before = await db.service.findUnique({ where: { id } });
      if (!before) throw new HttpError(404, "Not found");
      previous = { published: before.published, title: before.title, availability: before.availability };
      await db.service.update({ where: { id }, data: await parseBodyPartial(req, serviceSchema) });
    } else if (p.type === "industries") {
      const before = await db.industry.findUnique({ where: { id } });
      if (!before) throw new HttpError(404, "Not found");
      previous = { published: before.published, name: before.name };
      await db.industry.update({ where: { id }, data: await parseBodyPartial(req, industrySchema) });
    } else if (p.type === "portfolio") {
      const before = await db.portfolioProject.findUnique({ where: { id } });
      if (!before) throw new HttpError(404, "Not found");
      const d = await parseBodyPartial(req, portfolioSchema);
      const problems = await portfolioProblems({ ...d, modelId: d.modelId !== undefined ? d.modelId : before.modelId, featuredJobId: d.featuredJobId !== undefined ? d.featuredJobId : before.featuredJobId }, before);
      if (problems.length) throw new HttpError(409, problems.join(" "));
      previous = { published: before.published, designation: before.designation, clientName: before.clientName, title: before.title };
      const publishedAt = d.published === true && !before.published ? new Date() : d.published === false ? null : undefined;
      await db.portfolioProject.update({ where: { id }, data: { ...d, ...(publishedAt !== undefined ? { publishedAt } : {}) } as Prisma.PortfolioProjectUncheckedUpdateInput });
    } else throw new HttpError(404, "Not found");
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new HttpError(409, "That slug is already in use.");
    throw e;
  }
  await audit({ actorId: admin.id, action: `content.${p.type}.updated`, entityType: p.type, entityId: id, metadata: JSON.parse(JSON.stringify({ previous })) });
  return ok({ notice: "Saved" });
});

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const p = await ctx.params;
  const id = cuidParam(p.cid);
  let slug: string | null = null;
  if (p.type === "services") slug = (await db.service.delete({ where: { id } }).catch(() => null))?.slug ?? null;
  else if (p.type === "industries") slug = (await db.industry.delete({ where: { id } }).catch(() => null))?.slug ?? null;
  else if (p.type === "portfolio") slug = (await db.portfolioProject.delete({ where: { id } }).catch(() => null))?.slug ?? null;
  else throw new HttpError(404, "Not found");
  if (!slug) throw new HttpError(404, "Not found");
  await audit({ actorId: admin.id, action: `content.${p.type}.deleted`, entityType: p.type, entityId: id, metadata: { slug } });
  return ok({ notice: "Deleted" });
});
