import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { requireProjectAccess } from "@/lib/auth/permissions";
import { audit } from "@/lib/audit";
import { clientIp, handle, HttpError, jsonError, zodDetails } from "@/lib/http";
import { modelsVisibleWhere } from "@/lib/models/access";
import { modelMetaBase, modelMetaIssues, parseTags, revisionMetaSchema } from "@/lib/models/schema";
import { checkSourceFile, createModelWithRevision } from "@/lib/models/service";
import { modelDTO, revisionDTO } from "@/lib/models/dto";

/** GET /api/models — models visible to the caller (anonymous: PUBLIC only). Filters mirror the library. */
export const GET = handle(async (req: Request) => {
  const user = await getCurrentUser();
  const sp = new URL(req.url).searchParams;
  const and: Prisma.ModelWhereInput[] = [modelsVisibleWhere(user)];
  const q = sp.get("q")?.trim();
  if (q) and.push({ OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { tags: { has: q.toLowerCase() } }] });
  for (const k of ["industry", "discipline", "componentType", "ownership", "visibility"] as const) {
    const v = sp.get(k);
    if (v) and.push({ [k]: v });
  }
  const projectId = sp.get("projectId");
  if (projectId) and.push({ projectId: projectId === "none" ? null : projectId });
  const format = sp.get("format");
  if (format) and.push({ revisions: { some: { sourceFormat: format } } });

  const models = await db.model.findMany({
    where: { AND: and },
    orderBy: { updatedAt: "desc" },
    take: 200,
    include: { revisions: { orderBy: { revision: "desc" }, take: 1 }, project: { select: { id: true, code: true, name: true } } },
  });
  return NextResponse.json({
    models: models.map((m) => ({
      ...modelDTO(m),
      project: m.project,
      latestRevision: m.revisions[0] ? revisionDTO(m.revisions[0]) : null,
    })),
  });
});

/**
 * POST /api/models (multipart) — create a model and its first revision.
 * Fields: file, name, projectId?, description?, industry?, discipline?, componentType?, ownership?,
 * licence?, attribution?, sourceUrl?, visibility?, tags? (comma separated), label?, changeNote?
 */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const form = await req.formData().catch(() => null);
  if (!form) return jsonError(400, "Expected multipart/form-data");
  const s = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : null;
  };

  const projectId = s("projectId") || null;
  if (projectId) await requireProjectAccess(user, projectId, "edit");
  else if (user.role !== "ADMIN" && user.role !== "ENGINEER") throw new HttpError(403, "Insufficient permissions");

  const parsed = modelMetaBase.safeParse({
    name: s("name") ?? "",
    description: s("description"),
    industry: s("industry"),
    discipline: s("discipline"),
    componentType: s("componentType"),
    // Client work defaults to client-owned; nothing ever defaults to PUBLIC.
    ownership: s("ownership") || (projectId ? "CLIENT_OWNED" : "NATCAD_OWNED"),
    licence: s("licence"),
    attribution: s("attribution"),
    sourceUrl: s("sourceUrl"),
    visibility: s("visibility") || "PRIVATE",
    tags: parseTags(s("tags")).map((t) => t.toLowerCase()),
  });
  if (!parsed.success) return jsonError(400, "Invalid model details", zodDetails(parsed.error));
  const issues = modelMetaIssues(parsed.data, { projectId, isAdmin: user.role === "ADMIN" });
  if (issues.length) return jsonError(400, issues[0].message, issues);
  const rev = revisionMetaSchema.safeParse({ label: s("label"), changeNote: s("changeNote") });
  if (!rev.success) return jsonError(400, "Invalid revision details", zodDetails(rev.error));

  const file = checkSourceFile(form.get("file"));
  const { model, revision } = await createModelWithRevision({
    meta: parsed.data,
    projectId,
    file,
    userId: user.id,
    label: rev.data.label,
    changeNote: rev.data.changeNote,
  });
  await audit({
    actorId: user.id,
    action: "model.created",
    entityType: "model",
    entityId: model.id,
    metadata: { name: model.name, projectId, revisionId: revision.id, format: revision.sourceFormat, visibility: model.visibility },
    ip: await clientIp(),
  });
  return NextResponse.json({ model: modelDTO(model), revision: revisionDTO(revision, { includeLog: true }) }, { status: 201 });
});
