import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { clientIp, handle, jsonError, zodDetails } from "@/lib/http";
import { requireModel } from "@/lib/models/access";
import { modelMetaBase, modelMetaIssues } from "@/lib/models/schema";
import { modelDTO, revisionDTO } from "@/lib/models/dto";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/models/[id] — id or slug. */
export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const { model, perms } = await requireModel(user, id);
  const revisions = await db.modelRevision.findMany({ where: { modelId: model.id }, orderBy: { revision: "desc" } });
  return NextResponse.json({
    model: modelDTO(model),
    revisions: revisions.map((r) => revisionDTO(r, { includeLog: perms.isTeam })),
    permissions: { canEdit: perms.canEdit, isTeam: perms.isTeam },
  });
});

/** PATCH /api/models/[id] — edit metadata (partial). Only ADMIN may set PUBLIC. */
export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  const { model } = await requireModel(user, id, "edit");
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return jsonError(400, "Expected a JSON body");

  const merged = { ...modelDTO(model), ...(body as Record<string, unknown>) };
  const parsed = modelMetaBase.safeParse({
    name: merged.name,
    description: merged.description,
    industry: merged.industry,
    discipline: merged.discipline,
    componentType: merged.componentType,
    ownership: merged.ownership,
    licence: merged.licence,
    attribution: merged.attribution,
    sourceUrl: merged.sourceUrl,
    visibility: merged.visibility,
    tags: Array.isArray(merged.tags) ? merged.tags.map((t) => String(t).toLowerCase()) : [],
  });
  if (!parsed.success) return jsonError(400, "Invalid model details", zodDetails(parsed.error));
  const d = parsed.data;
  // A non-admin may keep or reduce an existing PUBLIC visibility, but never grant it.
  const grantingPublic = d.visibility === "PUBLIC" && model.visibility !== "PUBLIC";
  const issues = modelMetaIssues(d, { projectId: model.projectId, isAdmin: user.role === "ADMIN" || !grantingPublic });
  if (issues.length) return jsonError(400, issues[0].message, issues);

  const updated = await db.model.update({
    where: { id: model.id },
    data: {
      name: d.name,
      description: d.description,
      industry: d.industry,
      discipline: d.discipline,
      componentType: d.componentType,
      ownership: d.ownership,
      licence: d.licence,
      attribution: d.attribution,
      sourceUrl: d.sourceUrl,
      visibility: d.visibility,
      tags: d.tags,
    },
  });
  const changed = Object.keys(d).filter((k) => JSON.stringify((model as Record<string, unknown>)[k]) !== JSON.stringify((updated as Record<string, unknown>)[k]));
  await audit({
    actorId: user.id,
    action: model.visibility !== updated.visibility ? "model.visibility_changed" : "model.updated",
    entityType: "model",
    entityId: model.id,
    metadata: { changed, from: model.visibility, to: updated.visibility },
    ip: await clientIp(),
  });
  return NextResponse.json({ model: modelDTO(updated) });
});
