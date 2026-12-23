import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { cuidParam, projectApi, route } from "@/lib/workspace/guards";
import { checksWhere } from "@/lib/workspace/visibility";
import { toCsv } from "@/lib/workspace/engineering";

/** CSV export of the validation checks the viewer may see. */
export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const { user, access } = await projectApi(id);
  const project = await db.project.findUniqueOrThrow({ where: { id }, select: { code: true } });
  const checks = await db.validationCheck.findMany({ where: checksWhere(access), orderBy: { createdAt: "asc" }, include: { requirement: { select: { code: true } } } });
  const reviewers = new Map((await db.user.findMany({ where: { id: { in: checks.map((c) => c.reviewerId).filter(Boolean) as string[] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const csv = toCsv(
    ["check_id", "name", "requirement", "category", "source", "status", "measured_value", "comparator", "threshold", "unit", "evidence", "evidence_ref", "reviewer", "reviewed_at", "evaluated_at", "notes", "corrective_action", ...(access.isTeam ? ["client_visible"] : [])],
    checks.map((c) => [
      c.id, c.name, c.requirement?.code ?? "", c.category, c.source, c.status, c.measuredValue, c.comparator, c.threshold, c.unit, c.evidence,
      c.evidenceRef ? JSON.stringify(c.evidenceRef) : "", c.reviewerId ? reviewers.get(c.reviewerId) ?? c.reviewerId : "", c.reviewedAt, c.evaluatedAt, c.notes, c.correctiveAction,
      ...(access.isTeam ? [c.clientVisible] : []),
    ]),
  );
  await audit({ actorId: user.id, action: "validation_checks.exported", entityType: "project", entityId: id, metadata: { count: checks.length } });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${project.code}-validation-checks.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
});
