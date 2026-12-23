import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { sendEmail } from "@/lib/email";
import { createInviteLink } from "@/lib/auth/invite";
import { cuidParam, ok, parseBody, requireRoleApi, route } from "@/lib/workspace/guards";

/** Generate an activation or password-reset link (also emailed; shown to the admin because SMTP may be off). */
export const POST = route(async (req: Request, ctx: { params: Promise<{ uid: string }> }) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const uid = cuidParam((await ctx.params).uid);
  const { purpose } = await parseBody(req, z.object({ purpose: z.enum(["ACTIVATE", "RESET"]) }));
  const user = await db.user.findUnique({ where: { id: uid } });
  if (!user) throw new HttpError(404, "Not found");
  if (!user.active) throw new HttpError(409, "Reactivate the account before issuing a link.");
  // Invalidate previous unused links of the same purpose.
  await db.inviteToken.updateMany({ where: { userId: uid, usedAt: null, purpose }, data: { usedAt: new Date() } });
  const link = await createInviteLink(uid, purpose, purpose === "RESET" ? 1 : 7);
  const mail = await sendEmail(
    user.email,
    purpose === "RESET" ? "Reset your Natcadstudios password" : "Activate your Natcadstudios workspace account",
    `Hello ${user.name},\n\n${purpose === "RESET" ? "Use this link within 24 hours to set a new password" : "Use this link within 7 days to activate your account"}:\n${link}\n\nIf you did not expect this, ignore this email.\n\nNatcadstudios`,
  );
  await audit({ actorId: admin.id, action: purpose === "RESET" ? "user.reset_link_issued" : "user.invite_issued", entityType: "user", entityId: uid, metadata: { email: mail } });
  return ok({ url: link, notice: `${purpose === "RESET" ? "Reset" : "Activation"} link (email ${mail === "SENT" ? "sent" : "not delivered"}):\n${link}` });
});
