import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { clientIp, handle, jsonError, zodDetails } from "@/lib/http";
import { requireModel } from "@/lib/models/access";
import { revisionMetaSchema } from "@/lib/models/schema";
import { checkSourceFile, createRevision } from "@/lib/models/service";
import { revisionDTO } from "@/lib/models/dto";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const { model, perms } = await requireModel(user, id);
  const revisions = await db.modelRevision.findMany({ where: { modelId: model.id }, orderBy: { revision: "desc" } });
  return NextResponse.json({ revisions: revisions.map((r) => revisionDTO(r, { includeLog: perms.isTeam })) });
});

/** POST /api/models/[id]/revisions (multipart: file, label?, changeNote?) — next revision number. */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  const { model } = await requireModel(user, id, "edit");
  const form = await req.formData().catch(() => null);
  if (!form) return jsonError(400, "Expected multipart/form-data");
  const str = (k: string) => (typeof form.get(k) === "string" ? (form.get(k) as string) : null);
  const meta = revisionMetaSchema.safeParse({ label: str("label"), changeNote: str("changeNote") });
  if (!meta.success) return jsonError(400, "Invalid revision details", zodDetails(meta.error));
  const file = checkSourceFile(form.get("file"));
  const revision = await createRevision({ model, file, userId: user.id, label: meta.data.label, changeNote: meta.data.changeNote });
  await db.model.update({ where: { id: model.id }, data: { updatedAt: new Date() } });
  await audit({
    actorId: user.id,
    action: "model.revision_uploaded",
    entityType: "model_revision",
    entityId: revision.id,
    metadata: { modelId: model.id, revision: revision.revision, format: revision.sourceFormat },
    ip: await clientIp(),
  });
  return NextResponse.json({ revision: revisionDTO(revision, { includeLog: true }) }, { status: 201 });
});
