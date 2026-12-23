import { cuidParam, ok, requireRoleApi, route } from "@/lib/workspace/guards";
import { sendQuotation } from "@/lib/workspace/enquiries";

export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string; qid: string }> }) => {
  const p = await ctx.params;
  const user = await requireRoleApi(["ADMIN", "ENGINEER"]);
  const mail = await sendQuotation(user, cuidParam(p.id), cuidParam(p.qid));
  return ok({ email: mail, notice: mail === "SENT" ? "Quotation sent to the client." : `Quotation marked as sent. Email not delivered (${mail}); see the outbox.` });
});
