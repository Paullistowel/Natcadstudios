import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBodyPartial, requireRoleApi, route, zf } from "@/lib/workspace/guards";

const schema = z.object({
  role: z.enum(["ADMIN", "ENGINEER", "CLIENT"]),
  active: zf.bool(),
  name: zf.str(200),
  organisation: zf.optStr(200),
});

/** Change role / deactivate. Deactivation also kills sessions and outstanding invite links. */
export const PATCH = route(async (req: Request, ctx: { params: Promise<{ uid: string }> }) => {
  const admin = await requireRoleApi(["ADMIN"]);
  const uid = cuidParam((await ctx.params).uid);
  const target = await db.user.findUnique({ where: { id: uid } });
  if (!target) throw new HttpError(404, "Not found");
  const d = await parseBodyPartial(req, schema);
  if (uid === admin.id && ((d.role && d.role !== "ADMIN") || d.active === false)) throw new HttpError(409, "You cannot demote or deactivate your own account.");
  if (target.role === "ADMIN" && ((d.role && d.role !== "ADMIN") || d.active === false)) {
    const admins = await db.user.count({ where: { role: "ADMIN", active: true, id: { not: uid } } });
    if (admins === 0) throw new HttpError(409, "At least one active administrator must remain.");
  }
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: uid }, data: d });
    if (d.active === false || (d.role && d.role !== target.role)) {
      // Role changes and deactivation take effect immediately: revoke sessions.
      await tx.session.deleteMany({ where: { userId: uid } });
    }
    if (d.active === false) await tx.inviteToken.deleteMany({ where: { userId: uid, usedAt: null } });
  });
  await audit({
    actorId: admin.id,
    action: d.active === false ? "user.deactivated" : d.active === true && !target.active ? "user.reactivated" : d.role && d.role !== target.role ? "user.role_changed" : "user.updated",
    entityType: "user",
    entityId: uid,
    metadata: JSON.parse(JSON.stringify({ previous: { role: target.role, active: target.active, name: target.name }, next: d })),
  });
  return ok({ notice: d.active === false ? "User deactivated and signed out everywhere" : "User updated" });
});
