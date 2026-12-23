import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { saveUpload } from "@/lib/storage/files";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";
import { recordTest } from "@/lib/workspace/records";
import { CHECK_STATUSES } from "@/lib/workspace/engineering";

const schema = z.object({
  measuredValue: zf.num(),
  unit: zf.optStr(30),
  conditions: zf.optStr(5000),
  notes: zf.optStr(10000),
  result: z.preprocess((v) => (v === "" || v === "AUTO" ? null : v), z.enum(CHECK_STATUSES).nullable()).optional(),
  overrideNote: zf.optStr(5000),
  performedAt: zf.date(),
  performedById: z.preprocess((v) => (v === "" ? null : v), z.string().max(64).nullable()).optional(),
  evidence: z.instanceof(File).optional(),
});

/** Record a test execution (multipart, optional evidence file). Creates/updates the PHYSICAL_TEST validation check. */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string; planId: string; caseId: string }> }) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user, access } = await projectApi(id, "edit");
  const tc = await db.testCase.findFirst({ where: { id: cuidParam(p.caseId), planId: cuidParam(p.planId), plan: { projectId: id } }, select: { id: true } });
  if (!tc) throw new HttpError(404, "Not found");
  const data = await parseBody(req, schema);
  let evidenceFileId: string | null = null;
  if (data.evidence && data.evidence.size > 0) {
    const f = await saveUpload(data.evidence, { purpose: "TEST_EVIDENCE", kind: "TEST_EVIDENCE", uploadedById: user.id, projectId: id });
    evidenceFileId = f.id;
  }
  const r = await recordTest(user, access, tc.id, {
    measuredValue: data.measuredValue ?? null,
    unit: data.unit ?? null,
    conditions: data.conditions ?? null,
    notes: data.notes ?? null,
    requestedResult: data.result ?? null,
    overrideNote: data.overrideNote ?? null,
    performedAt: data.performedAt ?? new Date(),
    performedById: data.performedById ?? null,
    evidenceFileId,
  });
  return ok(
    { id: r.record.id, result: r.resolved.result, auto: r.resolved.auto, overridden: r.resolved.overridden, checkId: r.check.id, notice: `Recorded: ${r.resolved.result}${r.resolved.overridden ? ` (override of ${r.resolved.auto})` : r.resolved.auto ? " (computed from threshold)" : ""}` },
    201,
  );
});
