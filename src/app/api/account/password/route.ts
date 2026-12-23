import { clientIp } from "@/lib/http";
import { changePassword, currentTokenHash, passwordSchema } from "@/lib/workspace/account";
import { ok, parseBody, requireSignedIn, route } from "@/lib/workspace/guards";

/** POST /api/account/password { currentPassword, newPassword, confirmPassword } — also signs out all other sessions. */
export const POST = route(async (req: Request) => {
  const user = await requireSignedIn();
  const { revoked } = await changePassword(user.id, await currentTokenHash(), await parseBody(req, passwordSchema), await clientIp());
  return ok({ revoked, notice: `Password changed. ${revoked} other session${revoked === 1 ? "" : "s"} signed out.` });
});
