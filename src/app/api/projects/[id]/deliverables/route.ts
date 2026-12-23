import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { saveUpload } from "@/lib/storage/files";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";
import { deliverablesWhere } from "@/lib/workspace/visibility";

type Ctx = { params: Promise<{ id: string }> };

/** Deliverables. Clients see released items only. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { access } = await projectApi(id);
  const deliverables = await db.deliverable.findMany({ where: deliverablesWhere(access), orderBy: { createdAt: "desc" } });
  return ok({ deliverables });
});

const schema = z.object({
  title: zf.str(200),
  description: zf.optStr(5000),
  kind: z.enum(["CAD", "DRAWING", "REPORT", "EXPORT", "FILE"]).default("FILE"),
  file: z.instanceof(File, { message: "Attach a file" }),
});

export const POST = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { user } = await projectApi(id, "edit");
  const d = await parseBody(req, schema);
  if (d.file.size === 0) throw new HttpError(400, "Attach a file");
  const file = await saveUpload(d.file, { purpose: "DELIVERABLE", kind: "DELIVERABLE", uploadedById: user.id, projectId: id });
  const del = await db.deliverable.create({ data: { projectId: id, title: d.title, description: d.description ?? null, kind: d.kind, fileId: file.id, createdById: user.id } });
  await audit({ actorId: user.id, action: "deliverable.uploaded", entityType: "deliverable", entityId: del.id, metadata: { projectId: id, fileId: file.id, sha256: file.sha256, name: file.originalName } });
  return ok({ id: del.id, fileId: file.id, notice: "Deliverable uploaded (not yet released)" }, 201);
});
