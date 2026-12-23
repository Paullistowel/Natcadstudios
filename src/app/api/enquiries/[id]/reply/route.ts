import { z } from "zod";
import { cuidParam, ok, parseBody, requireRoleApi, route, zf } from "@/lib/workspace/guards";
import { clientReply } from "@/lib/workspace/enquiries";

/** Client reply to an information request (event type CLIENT_REPLY). */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const user = await requireRoleApi(["CLIENT"]);
  const { message } = await parseBody(req, z.object({ message: zf.str(10000) }));
  await clientReply(user, id, message);
  return ok({ notice: "Reply sent to the engineering team" });
});
