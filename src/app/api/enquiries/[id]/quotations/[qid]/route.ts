import { cuidParam, ok, parseBody, requireRoleApi, route } from "@/lib/workspace/guards";
import { updateQuotation } from "@/lib/workspace/enquiries";
import { quotationSchema } from "@/lib/workspace/schemas";

export const PATCH = route(async (req: Request, ctx: { params: Promise<{ id: string; qid: string }> }) => {
  const p = await ctx.params;
  const user = await requireRoleApi(["ADMIN", "ENGINEER"]);
  const q = await parseBody(req, quotationSchema);
  await updateQuotation(user, cuidParam(p.id), cuidParam(p.qid), q);
  return ok({ notice: "Draft updated" });
});
