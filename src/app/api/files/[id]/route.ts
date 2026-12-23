import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { storage } from "@/lib/storage/driver";
import { canReadFile, verifySignature } from "@/lib/storage/files";
import { audit } from "@/lib/audit";
import { clientIp, jsonError } from "@/lib/http";

/**
 * Authorised file download. Access is granted by an active session that passes canReadFile(),
 * or by a valid short-lived signature (?exp=&sig=). Unauthorised requests get 404 (no existence leak).
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const file = await db.storedFile.findUnique({ where: { id } });
  if (!file) return jsonError(404, "Not found");

  const signed = verifySignature(file.id, url.searchParams.get("exp"), url.searchParams.get("sig"));
  const user = await getCurrentUser();
  if (!signed && !(await canReadFile(user, file))) return jsonError(404, "Not found");

  // Audit downloads of private engineering data (skip viewer/result fetches for public files).
  if (file.visibility !== "PUBLIC" && url.searchParams.get("download") === "1") {
    await audit({ actorId: user?.id, action: "file.downloaded", entityType: "file", entityId: file.id, metadata: { name: file.originalName, signed }, ip: await clientIp() });
  }

  const store = storage();
  if (!(await store.exists(file.key))) {
    console.error(`[files] bytes missing for stored file ${file.id} (${file.key})`);
    return jsonError(410, "File content is unavailable");
  }
  const body = store.stream(file.key);
  const disposition = url.searchParams.get("download") === "1" ? "attachment" : "inline";
  return new Response(body, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.size),
      "Content-Disposition": `${disposition}; filename="${encodeURIComponent(file.originalName)}"`,
      "Cache-Control": file.visibility === "PUBLIC" ? "public, max-age=3600" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ETag: `"${file.sha256}"`,
    },
  });
}
