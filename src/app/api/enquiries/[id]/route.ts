import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBody, requireSignedIn, route, zf } from "@/lib/workspace/guards";
import { assignEnquiry, enquiryForUser, updateAssessment } from "@/lib/workspace/enquiries";
import { CLIENT_EVENT_WHERE, CLIENT_QUOTATION_SELECT, CLIENT_QUOTATION_STATUSES } from "@/lib/workspace/visibility";

type Ctx = { params: Promise<{ id: string }> };

/** Enquiry detail. Clients receive a redacted view: no internal events, assessment or cost estimates. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const user = await requireSignedIn();
  const { staff } = await enquiryForUser(user, id);
  if (staff) {
    const enquiry = await db.enquiry.findUnique({
      where: { id },
      include: { files: { include: { file: true } }, events: { orderBy: { createdAt: "asc" } }, consultations: true, quotations: { orderBy: { version: "desc" } } },
    });
    return ok({ enquiry });
  }
  const enquiry = await db.enquiry.findUnique({
    where: { id },
    select: {
      id: true, reference: true, status: true, projectName: true, organisation: true, contactName: true, email: true, industry: true,
      discipline: true, category: true, problem: true, description: true, modellingWork: true, simulationWork: true, testingWork: true,
      materialsConditions: true, deadline: true, budgetRange: true, deliverables: true, notes: true, createdAt: true,
      files: { select: { file: { select: { id: true, originalName: true, size: true } } } },
      events: { where: CLIENT_EVENT_WHERE, orderBy: { createdAt: "asc" }, select: { id: true, type: true, fromStatus: true, toStatus: true, body: true, createdAt: true } },
      quotations: { where: { status: { in: [...CLIENT_QUOTATION_STATUSES] } }, orderBy: { version: "desc" }, select: CLIENT_QUOTATION_SELECT },
    },
  });
  return ok({ enquiry });
});

const patchSchema = z.object({
  assigneeId: z.preprocess((v) => (v === "" ? null : v), z.string().min(1).max(64).nullable()).optional(),
  feasibility: z.enum(["NOT_ASSESSED", "FEASIBLE", "FEASIBLE_WITH_CONDITIONS", "NOT_FEASIBLE"]).optional(),
  feasibilityNotes: zf.optStr(10000),
  scopeSummary: zf.optStr(10000),
});

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const user = await requireSignedIn();
  if (user.role === "CLIENT") throw new HttpError(404, "Not found");
  const body = await parseBody(req, patchSchema);
  if (body.assigneeId !== undefined) await assignEnquiry(user, id, body.assigneeId);
  const assessment = { feasibility: body.feasibility, feasibilityNotes: body.feasibilityNotes, scopeSummary: body.scopeSummary };
  if (Object.values(assessment).some((v) => v !== undefined)) await updateAssessment(user, id, assessment);
  return ok({ notice: "Saved" });
});
