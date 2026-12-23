import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { hashPassword, PASSWORD_MIN_LENGTH, verifyPassword } from "../auth/password";
import { hashToken, SESSION_COOKIE } from "../auth/session";
import { HttpError } from "../http";
import { rateLimit } from "../rate-limit";
import { ValidationError, zf } from "./guards";

/**
 * Self-service account settings. Every function takes the id of the signed-in user and only ever touches that
 * user's own rows. Email, role and activation stay with administrators.
 */

export const profileSchema = z.object({
  name: zf.str(200),
  organisation: zf.optStr(200),
  phone: z
    .preprocess((v) => (v === "" || v === undefined ? null : v), z.string().trim().max(40).regex(/^[+()\d][\d\s().+-]{4,}$/, "Enter a valid phone number").nullable())
    .optional(),
});

export const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(200),
    newPassword: z.string().min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`).max(200),
    confirmPassword: z.string().max(200),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ["confirmPassword"], message: "The new passwords do not match" })
  .refine((d) => d.newPassword !== d.currentPassword, { path: ["newPassword"], message: "Choose a password you are not using now" });

/** Hash of the session cookie on this request; identifies the current session without exposing it. */
export async function currentTokenHash(): Promise<string> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) throw new HttpError(401, "Authentication required");
  return hashToken(token);
}

export async function limitAccountWrites(userId: string) {
  if (!(await rateLimit(`account:${userId}`, 30, 900))) throw new HttpError(429, "Too many changes. Try again in 15 minutes.");
}

export async function updateProfile(userId: string, data: Partial<z.infer<typeof profileSchema>>, ip: string | null = null) {
  const before = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, organisation: true, phone: true } });
  const changed = (["name", "organisation", "phone"] as const).filter((k) => data[k] !== undefined && data[k] !== before[k]);
  if (changed.length === 0) return { changed };
  await db.user.update({ where: { id: userId }, data: Object.fromEntries(changed.map((k) => [k, data[k]])) });
  // Phone numbers are personal data: the audit entry records that the field changed, not its values.
  const pick = (o: Record<string, unknown>) => Object.fromEntries(changed.filter((k) => k !== "phone").map((k) => [k, (o[k] as string | null) ?? null]));
  await audit({ actorId: userId, action: "account.profile_updated", entityType: "user", entityId: userId, metadata: { fields: changed, previous: pick(before), next: pick(data) }, ip });
  return { changed };
}

/**
 * Changes the password after checking the current one, then signs out every other session and voids unused
 * activation / reset links. Attempts are limited per user, because a stolen session could otherwise guess.
 */
export async function changePassword(userId: string, keepTokenHash: string, input: z.infer<typeof passwordSchema>, ip: string | null = null) {
  if (!(await rateLimit(`account-password:${userId}`, 5, 900))) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
  if (!user.passwordHash || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
    await audit({ actorId: userId, action: "account.password_change_failed", entityType: "user", entityId: userId, ip });
    throw new ValidationError([{ path: "currentPassword", message: "The current password is incorrect" }]);
  }
  const passwordHash = await hashPassword(input.newPassword);
  const [, sessions] = await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId, tokenHash: { not: keepTokenHash } } }),
    db.inviteToken.deleteMany({ where: { userId, usedAt: null } }),
  ]);
  await audit({ actorId: userId, action: "account.password_changed", entityType: "user", entityId: userId, metadata: { sessionsRevoked: sessions.count }, ip });
  return { revoked: sessions.count };
}

export type SessionInfo = { id: string; device: string; ip: string | null; createdAt: Date; expiresAt: Date; current: boolean };

/** Unexpired sessions, current first. Token hashes never leave this function. */
export async function listSessions(userId: string, tokenHash: string): Promise<SessionInfo[]> {
  const rows = await db.session.findMany({ where: { userId, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, take: 100 });
  return rows
    .map((s) => ({ id: s.id, device: describeUserAgent(s.userAgent), ip: s.ip, createdAt: s.createdAt, expiresAt: s.expiresAt, current: s.tokenHash === tokenHash }))
    .sort((a, b) => Number(b.current) - Number(a.current));
}

/** Signs out one other session of the same user. 404 for anything else, including another user's session id. */
export async function revokeSession(userId: string, tokenHash: string, sessionId: string, ip: string | null = null) {
  const s = await db.session.findFirst({ where: { id: sessionId, userId }, select: { id: true, tokenHash: true } });
  if (!s) throw new HttpError(404, "Session not found");
  if (s.tokenHash === tokenHash) throw new HttpError(409, "This is your current session. Use Sign out instead.");
  await db.session.deleteMany({ where: { id: s.id, userId } });
  await audit({ actorId: userId, action: "account.session_revoked", entityType: "session", entityId: s.id, ip });
}

export async function revokeOtherSessions(userId: string, tokenHash: string, ip: string | null = null) {
  const { count } = await db.session.deleteMany({ where: { userId, tokenHash: { not: tokenHash } } });
  await audit({ actorId: userId, action: "account.sessions_revoked", entityType: "user", entityId: userId, metadata: { count }, ip });
  return count;
}

/** "Chrome on macOS". Order matters: Edge and Opera also claim to be Chrome, and Chrome claims to be Safari. */
export function describeUserAgent(ua: string | null): string {
  if (!ua) return "Unknown device";
  const first = (rules: [RegExp, string][]) => rules.find(([re]) => re.test(ua))?.[1];
  const browser = first([[/Edg\//, "Edge"], [/OPR\//, "Opera"], [/Firefox\//, "Firefox"], [/Headless|Chrome\/|CriOS\//, "Chrome"], [/Safari\//, "Safari"]]);
  const os = first([[/iPhone|iPad/, "iOS"], [/Android/, "Android"], [/Windows/, "Windows"], [/Mac OS X|Macintosh/, "macOS"], [/Linux/, "Linux"]]);
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? `API client (${ua.split(/[\s/]/)[0].slice(0, 30)})`;
}
