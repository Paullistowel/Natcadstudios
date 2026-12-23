import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, PASSWORD_MIN_LENGTH } from "@/lib/auth/password";
import { createSession, hashToken } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { clientIp, handle, jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

const body = z.object({ token: z.string().min(20).max(200), password: z.string().min(PASSWORD_MIN_LENGTH).max(200) });

/** Completes a client invitation or password reset by setting a password. */
export const POST = handle(async (req: Request) => {
  const ip = await clientIp();
  if (!(await rateLimit(`activate:${ip}`, 10, 900))) return jsonError(429, "Too many attempts");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
  const invite = await db.inviteToken.findUnique({ where: { tokenHash: hashToken(parsed.data.token) } });
  if (!invite || invite.usedAt || invite.expiresAt < new Date()) return jsonError(400, "This link is invalid or has expired");
  await db.$transaction([
    db.user.update({ where: { id: invite.userId }, data: { passwordHash: await hashPassword(parsed.data.password), active: true } }),
    db.inviteToken.update({ where: { id: invite.id }, data: { usedAt: new Date() } }),
  ]);
  await createSession(invite.userId, { ip, userAgent: (await headers()).get("user-agent") });
  await audit({ actorId: invite.userId, action: `auth.${invite.purpose.toLowerCase()}`, entityType: "user", entityId: invite.userId, ip });
  return NextResponse.json({ ok: true });
});
