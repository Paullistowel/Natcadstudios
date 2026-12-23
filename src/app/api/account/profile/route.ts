import { clientIp } from "@/lib/http";
import { limitAccountWrites, profileSchema, updateProfile } from "@/lib/workspace/account";
import { ok, parseBodyPartial, requireSignedIn, route } from "@/lib/workspace/guards";

/** PATCH /api/account/profile { name?, organisation?, phone? } — the signed-in user's own details. */
export const PATCH = route(async (req: Request) => {
  const user = await requireSignedIn();
  await limitAccountWrites(user.id);
  const { changed } = await updateProfile(user.id, await parseBodyPartial(req, profileSchema), await clientIp());
  return ok({ changed, notice: changed.length ? "Profile updated" : "No changes to save" });
});
