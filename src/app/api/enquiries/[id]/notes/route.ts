import { z } from "zod";
import { cuidParam, ok, parseBody, requireRoleApi, route, zf } from "@/lib/workspace/guards";
import { addInternalNote } from "@/lib/workspace/enquiries";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const user = await requireRoleApi(["ADMIN", "ENGINEER"]);
  const { body } = await parseBody(req, z.object({ body: zf.str(10000) }));
  await addInternalNote(user, id, body);
  return ok({ notice: "Internal note added" });
});
