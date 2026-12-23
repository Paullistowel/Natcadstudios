import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { saveUpload } from "@/lib/storage/files";
import { cuidParam, ok, parseBody, requireRoleApi, route, zf } from "@/lib/workspace/guards";

type Ctx = { params: Promise<{ type: string; cid: string }> };
type GalleryItem = { fileId: string; caption?: string | null };

async function load(ctx: Ctx) {
  const p = await ctx.params;
  if (p.type !== "portfolio") throw new HttpError(404, "Not found");
  const item = await db.portfolioProject.findUnique({ where: { id: cuidParam(p.cid) } });
  if (!item) throw new HttpError(404, "Not found");
  return item;
}

/** Upload a gallery image (purpose IMAGE, PUBLIC visibility) and append it; optionally set as cover. */
export const POST = route(async (req: Request, ctx: Ctx) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const item = await load(ctx);
  const d = await parseBody(req, z.object({ file: z.instanceof(File, { message: "Choose an image" }), caption: zf.optStr(300), cover: zf.bool() }));
  const f = await saveUpload(d.file, { purpose: "IMAGE", kind: "IMAGE", uploadedById: admin.id, visibility: "PUBLIC" });
  const gallery = [...((item.gallery as GalleryItem[] | null) ?? []), { fileId: f.id, caption: d.caption ?? null }];
  await db.portfolioProject.update({ where: { id: item.id }, data: { gallery: gallery as Prisma.InputJsonValue, ...(d.cover || !item.coverFileId ? { coverFileId: f.id } : {}) } });
  await audit({ actorId: admin.id, action: "content.portfolio.image_added", entityType: "portfolio", entityId: item.id, metadata: { fileId: f.id } });
  return ok({ fileId: f.id, notice: "Image added" }, 201);
});

/** Remove an image from the gallery (the stored file is kept). */
export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const item = await load(ctx);
  const { fileId } = await parseBody(req, z.object({ fileId: zf.id() }));
  const gallery = ((item.gallery as GalleryItem[] | null) ?? []).filter((g) => g.fileId !== fileId);
  await db.portfolioProject.update({ where: { id: item.id }, data: { gallery: gallery as Prisma.InputJsonValue, ...(item.coverFileId === fileId ? { coverFileId: gallery[0]?.fileId ?? null } : {}) } });
  await audit({ actorId: admin.id, action: "content.portfolio.image_removed", entityType: "portfolio", entityId: item.id, metadata: { fileId } });
  return ok({ notice: "Image removed" });
});

/** Set the cover image. */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const item = await load(ctx);
  const { fileId } = await parseBody(req, z.object({ fileId: zf.id() }));
  if (!((item.gallery as GalleryItem[] | null) ?? []).some((g) => g.fileId === fileId)) throw new HttpError(400, "Image is not in the gallery");
  await db.portfolioProject.update({ where: { id: item.id }, data: { coverFileId: fileId } });
  await audit({ actorId: admin.id, action: "content.portfolio.cover_set", entityType: "portfolio", entityId: item.id, metadata: { fileId } });
  return ok({ notice: "Cover set" });
});
