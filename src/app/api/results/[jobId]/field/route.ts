import { getCurrentUser } from "@/lib/auth/session";
import { handle } from "@/lib/http";
import { readFieldFile, requireSucceededResult } from "@/lib/simulation/results";

type Ctx = { params: Promise<{ jobId: string }> };

/**
 * GET /api/results/[jobId]/field — the NCSR result field (CONTRACTS §5) for a SUCCEEDED job,
 * authorised with the same study rules as the result summary (clients: clientVisible only).
 */
export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { jobId } = await ctx.params;
  const user = await getCurrentUser();
  const { result, job } = await requireSucceededResult(user, jobId);
  const { file, data } = await readFieldFile(result.fieldFileId);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(data.length),
      "Cache-Control": job.study.revision.model.visibility === "PUBLIC" ? "public, max-age=3600" : "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
      ETag: `"${file.sha256}"`,
    },
  });
});
