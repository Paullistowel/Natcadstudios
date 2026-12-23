import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { sendEmail } from "@/lib/email";
import { createInviteLink } from "@/lib/auth/invite";
import { ok, parseBody, requireRoleApi, route, zf } from "@/lib/workspace/guards";

export const GET = route(async () => {
  await requireRoleApi(["ADMIN"]);
  const users = await db.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, email: true, name: true, role: true, organisation: true, active: true, lastLoginAt: true, createdAt: true },
  });
  return ok({ users });
});

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  name: zf.str(200),
  role: z.enum(["ADMIN", "ENGINEER", "CLIENT"]),
  organisation: zf.optStr(200),
  phone: zf.optStr(50),
});

/** Create a user without a password; they activate through a one-time invite link. */
export const POST = route(async (req: Request) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const d = await parseBody(req, schema);
  if (await db.user.findUnique({ where: { email: d.email } })) throw new HttpError(409, "A user with this email already exists.");
  const user = await db.user.create({ data: { email: d.email, name: d.name, role: d.role, organisation: d.organisation ?? null, phone: d.phone ?? null, passwordHash: null } });
  const link = await createInviteLink(user.id, "ACTIVATE", 7);
  const mail = await sendEmail(user.email, "Your Natcadstudios workspace account", `Hello ${user.name},\n\nAn account has been created for you on the Natcadstudios workspace. Set your password (link valid for 7 days):\n${link}\n\nNatcadstudios`);
  await audit({ actorId: admin.id, action: "user.created", entityType: "user", entityId: user.id, metadata: { email: user.email, role: user.role, email_status: mail } });
  return ok({ id: user.id, inviteUrl: link, notice: `User created. Activation link (email ${mail === "SENT" ? "sent" : "not delivered — share it securely"}):\n${link}` }, 201);
});
