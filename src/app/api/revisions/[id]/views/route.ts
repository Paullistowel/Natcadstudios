import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { handle, jsonError, zodDetails } from "@/lib/http";
import { requireRevision } from "@/lib/models/access";
import { savedViewSchema } from "@/lib/models/schema";

type Ctx = { params: Promise<{ id: string }> };

const viewDTO = (v: { id: string; name: string; camera: unknown; createdAt: Date; revisionId: string }) => ({
  id: v.id,
  name: v.name,
  camera: v.camera,
  revisionId: v.revisionId,
  createdAt: v.createdAt.toISOString(),
});

/** GET /api/revisions/[id]/views — the caller's own saved camera views. */
export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  await requireRevision(user, id);
  const views = await db.savedView.findMany({ where: { revisionId: id, userId: user.id }, orderBy: { createdAt: "asc" } });
  return NextResponse.json({ views: views.map(viewDTO) });
});

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  await requireRevision(user, id);
  const parsed = savedViewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid view", zodDetails(parsed.error));
  const count = await db.savedView.count({ where: { revisionId: id, userId: user.id } });
  if (count >= 50) return jsonError(400, "Saved view limit reached (50 per revision).");
  const view = await db.savedView.create({ data: { revisionId: id, userId: user.id, name: parsed.data.name, camera: parsed.data.camera } });
  return NextResponse.json({ view: viewDTO(view) }, { status: 201 });
});
