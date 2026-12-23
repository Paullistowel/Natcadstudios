import { clientIp } from "@/lib/http";
import { currentTokenHash, limitAccountWrites, listSessions, revokeOtherSessions } from "@/lib/workspace/account";
import { ok, requireSignedIn, route } from "@/lib/workspace/guards";

/** GET /api/account/sessions — the signed-in user's active sessions. */
export const GET = route(async () => {
  const user = await requireSignedIn();
  return ok({ sessions: await listSessions(user.id, await currentTokenHash()) });
});

/** DELETE /api/account/sessions — sign out every session except this one. */
export const DELETE = route(async () => {
  const user = await requireSignedIn();
  await limitAccountWrites(user.id);
  const count = await revokeOtherSessions(user.id, await currentTokenHash(), await clientIp());
  return ok({ revoked: count, notice: `${count} other session${count === 1 ? "" : "s"} signed out` });
});
