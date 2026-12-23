import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { handle } from "@/lib/http";
import { requireJob } from "@/lib/models/access";
import { jobDTO } from "@/lib/models/dto";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/jobs/[id] — status, stage, progress and log tail exactly as reported by the worker.
 * `?snapshot=1` includes the immutable input snapshot.
 */
export const GET = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const { job, perms } = await requireJob(user, id);
  const withSnapshot = new URL(req.url).searchParams.get("snapshot") === "1";
  const dto = jobDTO(job, { tail: perms.isTeam ? 8000 : 0 });
  return NextResponse.json(
    {
      job: perms.isTeam ? dto : { ...dto, workerId: null, logTail: "", logLength: 0 },
      study: { id: job.study.id, name: job.study.name, revisionId: job.study.revisionId, modelSlug: job.study.revision.model.slug },
      inputSnapshot: withSnapshot ? job.inputSnapshot : undefined,
      permissions: { canEdit: perms.canEdit, isTeam: perms.isTeam },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});
