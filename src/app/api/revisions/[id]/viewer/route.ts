import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { handle, jsonError } from "@/lib/http";
import { requireRevision } from "@/lib/models/access";
import { storage } from "@/lib/storage/driver";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/revisions/[id]/viewer — the engine-generated viewer GLB, authorised by model visibility
 * (canViewModel), independent of the stored file's own visibility flag.
 */
export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const { revision } = await requireRevision(user, id);
  if (revision.status !== "READY" || !revision.viewerFileId) return jsonError(404, "Viewer file is not available for this revision");
  const file = await db.storedFile.findUnique({ where: { id: revision.viewerFileId } });
  if (!file) return jsonError(404, "Viewer file is missing");
  let body: Buffer;
  try {
    body = await storage().get(file.key);
  } catch {
    return jsonError(410, "Viewer file content is unavailable");
  }
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "model/gltf-binary",
      "Content-Length": String(body.length),
      "Cache-Control": revision.model.visibility === "PUBLIC" ? "public, max-age=3600" : "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
      ETag: `"${file.sha256}"`,
    },
  });
});
