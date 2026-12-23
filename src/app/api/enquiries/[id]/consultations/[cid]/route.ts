import { z } from "zod";
import { cuidParam, ok, parseBody, requireRoleApi, route, zf } from "@/lib/workspace/guards";
import { updateConsultation } from "@/lib/workspace/enquiries";

const schema = z.object({ status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).optional(), outcome: zf.optStr(10000) });

export const PATCH = route(async (req: Request, ctx: { params: Promise<{ id: string; cid: string }> }) => {
  const p = await ctx.params;
  const user = await requireRoleApi(["ADMIN", "ENGINEER"]);
  const data = await parseBody(req, schema);
  await updateConsultation(user, cuidParam(p.id), cuidParam(p.cid), data);
  return ok({ notice: "Consultation updated" });
});
