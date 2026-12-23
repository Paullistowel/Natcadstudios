import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { clientIp, handle, jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { requireStudy } from "@/lib/models/access";
import { jobDTO } from "@/lib/models/dto";
import { submitStudy } from "@/lib/simulation/submit";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/studies/[id]/submit — re-validate on the server, build the immutable input snapshot
 * (CONTRACTS §4), hash it and queue a job. The engine worker is the only thing that can mark it SUCCEEDED.
 */
export const POST = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  const { study } = await requireStudy(user, id, "edit");
  if (!(await rateLimit(`study-submit:${user.id}`, 30, 3600))) return jsonError(429, "Too many submissions — try again later.");
  const active = await db.simulationJob.count({ where: { studyId: study.id, status: { in: ["QUEUED", "RUNNING"] } } });
  if (active > 0) return jsonError(409, "This study already has a job queued or running.");

  const { issues, jobId, inputHash } = await submitStudy(study, user.id);
  if (!jobId) return NextResponse.json({ error: "Study setup has errors", issues }, { status: 422 });
  const job = await db.simulationJob.findUniqueOrThrow({ where: { id: jobId } });
  await audit({
    actorId: user.id,
    action: "simulation.job_submitted",
    entityType: "simulation_job",
    entityId: jobId,
    metadata: { studyId: study.id, revisionId: study.revisionId, inputHash },
    ip: await clientIp(),
  });
  return NextResponse.json({ job: jobDTO(job), issues }, { status: 201 });
});
