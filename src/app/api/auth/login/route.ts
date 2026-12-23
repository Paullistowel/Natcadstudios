import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { clientIp, handle, jsonError } from "@/lib/http";

// Used to spend equivalent bcrypt time when the account does not exist (limits user enumeration by timing).
let dummyHash: Promise<string> | null = null;

const body = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) });

export const POST = handle(async (req: Request) => {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Enter a valid email and password");
  const email = parsed.data.email.toLowerCase().trim();
  const ip = await clientIp();

  if (!(await rateLimit(`login:${ip}`, 20, 900)) || !(await rateLimit(`login-email:${email}`, 8, 900))) {
    return jsonError(429, "Too many sign-in attempts. Try again in 15 minutes.");
  }

  const user = await db.user.findUnique({ where: { email } });
  // Constant-ish work even when the user does not exist.
  const ok = user?.passwordHash ? await verifyPassword(parsed.data.password, user.passwordHash) : await verifyPassword(parsed.data.password, await (dummyHash ??= hashPassword("timing-equaliser")));
  if (!user || !ok || !user.active) {
    await audit({ action: "auth.login_failed", entityType: "user", entityId: user?.id, metadata: { email }, ip });
    return jsonError(401, "Incorrect email or password");
  }
  await createSession(user.id, { ip, userAgent: (await headers()).get("user-agent") });
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit({ actorId: user.id, action: "auth.login", entityType: "user", entityId: user.id, ip });
  return NextResponse.json({ ok: true, role: user.role });
});
