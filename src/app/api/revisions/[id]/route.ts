import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { handle } from "@/lib/http";
import { requireRevision } from "@/lib/models/access";
import { revisionDTO } from "@/lib/models/dto";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/revisions/[id] — processing status for polling (UPLOADED → PROCESSING → READY | FAILED). */
export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const { revision, perms } = await requireRevision(user, id);
  return NextResponse.json(
    { revision: revisionDTO(revision, { includeLog: perms.isTeam }), model: { id: revision.model.id, slug: revision.model.slug, name: revision.model.name } },
    { headers: { "Cache-Control": "no-store" } },
  );
});
