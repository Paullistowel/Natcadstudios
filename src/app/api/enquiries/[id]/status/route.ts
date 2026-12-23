import { z } from "zod";
import { cuidParam, ok, parseBody, requireRoleApi, route, zf } from "@/lib/workspace/guards";
import { changeEnquiryStatus } from "@/lib/workspace/enquiries";

const schema = z.object({
  to: z.enum(["NEW", "UNDER_REVIEW", "INFO_REQUESTED", "CONSULTATION", "QUOTATION_SENT", "AWAITING_APPROVAL", "APPROVED", "DECLINED", "CONVERTED"]),
  reason: zf.optStr(2000),
});

/** Generic status transition, validated against ENQUIRY_TRANSITIONS + role rules on the server. */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const user = await requireRoleApi(["ADMIN", "ENGINEER"]);
  const { to, reason } = await parseBody(req, schema);
  await changeEnquiryStatus(user, id, to, reason ?? null);
  return ok({ notice: `Status changed to ${to.replace(/_/g, " ").toLowerCase()}` });
});
