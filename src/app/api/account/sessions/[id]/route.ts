import { clientIp } from "@/lib/http";
import { currentTokenHash, limitAccountWrites, revokeSession } from "@/lib/workspace/account";
import { cuidParam, ok, requireSignedIn, route } from "@/lib/workspace/guards";

/** DELETE /api/account/sessions/[id] — sign out one other session. */
export const DELETE = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireSignedIn();
  await limitAccountWrites(user.id);
  await revokeSession(user.id, await currentTokenHash(), cuidParam((await ctx.params).id), await clientIp());
  return ok({ notice: "Session signed out" });
});
