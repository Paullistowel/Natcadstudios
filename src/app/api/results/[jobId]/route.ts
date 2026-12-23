import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { handle } from "@/lib/http";
import { jobDTO } from "@/lib/models/dto";
import { requireSucceededResult } from "@/lib/simulation/results";
import { limitationsFor, NOT_CERTIFICATION } from "@/lib/simulation/limitations";

type Ctx = { params: Promise<{ jobId: string }> };

/** GET /api/results/[jobId] — solver result summary + immutable inputs for a SUCCEEDED job. */
export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { jobId } = await ctx.params;
  const user = await getCurrentUser();
  const { job, perms } = await requireSucceededResult(user, jobId);
  const dto = jobDTO(job, { tail: 0 });
  return NextResponse.json({
    job: perms.isTeam ? dto : { ...dto, workerId: null },
    result: dto.result,
    inputSnapshot: job.inputSnapshot,
    studyType: job.study.type,
    fieldUrl: job.result?.fieldFileId ? `/api/results/${job.id}/field` : null,
    limitations: `${limitationsFor(job.study.type)} Simulation alone does not certify safety. ${NOT_CERTIFICATION}`,
  });
});
