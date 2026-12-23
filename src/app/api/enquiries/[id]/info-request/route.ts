import { z } from "zod";
import { cuidParam, ok, parseBody, requireRoleApi, route, zf } from "@/lib/workspace/guards";
import { requestInfo } from "@/lib/workspace/enquiries";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const user = await requireRoleApi(["ADMIN", "ENGINEER"]);
  const { message } = await parseBody(req, z.object({ message: zf.str(10000) }));
  const mail = await requestInfo(user, id, message);
  return ok({ notice: mail === "SENT" ? "Information requested — email sent to the client." : `Information requested. Email not delivered (${mail}); it is recorded in the outbox.` });
});
