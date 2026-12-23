import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { handle, jsonError, zodDetails } from "@/lib/http";
import { savedViewSchema } from "@/lib/models/schema";

type Ctx = { params: Promise<{ id: string }> };

/** Saved views are private to their owner: anyone else gets 404. */
async function ownView(id: string, userId: string) {
  const v = await db.savedView.findUnique({ where: { id } });
  if (!v || v.userId !== userId) return null;
  return v;
}

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  const v = await ownView(id, user.id);
  if (!v) return jsonError(404, "View not found");
  const parsed = savedViewSchema.partial().extend({ name: z.string().trim().min(1).max(80).optional() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid view", zodDetails(parsed.error));
  const updated = await db.savedView.update({
    where: { id },
    data: { name: parsed.data.name ?? undefined, camera: parsed.data.camera ?? undefined },
  });
  return NextResponse.json({ view: { id: updated.id, name: updated.name, camera: updated.camera, revisionId: updated.revisionId, createdAt: updated.createdAt.toISOString() } });
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  const v = await ownView(id, user.id);
  if (!v) return jsonError(404, "View not found");
  await db.savedView.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
