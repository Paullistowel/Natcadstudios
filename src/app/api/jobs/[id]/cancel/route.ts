import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { clientIp, handle, jsonError } from "@/lib/http";
import { requireJob } from "@/lib/models/access";
import { jobDTO } from "@/lib/models/dto";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/jobs/[id]/cancel. A QUEUED job not yet claimed is cancelled immediately (atomic
 * conditional update, so it cannot race the worker's claim). A RUNNING job gets `cancel_requested`,
 * which the worker honours between stages.
 */
export const POST = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  const { job } = await requireJob(user, id, "edit");
  if (!["QUEUED", "RUNNING"].includes(job.status)) return jsonError(409, `Job is already ${job.status.toLowerCase()}.`);
  const now = new Date();
  const immediate = await db.simulationJob.updateMany({
    where: { id: job.id, status: "QUEUED", workerId: null },
    data: { status: "CANCELLED", cancelRequested: true, finishedAt: now, error: "Cancelled before a worker claimed it." },
  });
  if (immediate.count === 0) {
    await db.simulationJob.updateMany({ where: { id: job.id, status: { in: ["QUEUED", "RUNNING"] } }, data: { cancelRequested: true } });
  }
  await audit({ actorId: user.id, action: "simulation.job_cancel_requested", entityType: "simulation_job", entityId: job.id, metadata: { immediate: immediate.count > 0 }, ip: await clientIp() });
  const fresh = await db.simulationJob.findUniqueOrThrow({ where: { id: job.id }, include: { result: true } });
  return NextResponse.json({ job: jobDTO(fresh) });
});
