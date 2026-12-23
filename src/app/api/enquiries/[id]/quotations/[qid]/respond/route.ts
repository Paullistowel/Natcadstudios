import { z } from "zod";
import { cuidParam, ok, parseBody, requireSignedIn, route, zf } from "@/lib/workspace/guards";
import { respondToQuotation } from "@/lib/workspace/enquiries";

const schema = z.object({ decision: z.enum(["ACCEPTED", "REJECTED"]), comment: zf.optStr(5000) });

/** Client accepts/declines; staff may record a response received by other means. */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string; qid: string }> }) => {
  const p = await ctx.params;
  const user = await requireSignedIn();
  const { decision, comment } = await parseBody(req, schema);
  await respondToQuotation(user, cuidParam(p.id), cuidParam(p.qid), decision, comment ?? null);
  return ok({ notice: decision === "ACCEPTED" ? "Quotation accepted. The team will confirm the commission." : "Quotation declined. The team has been notified." });
});
