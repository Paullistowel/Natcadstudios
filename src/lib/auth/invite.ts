import "server-only";
import { randomBytes } from "crypto";
import { db } from "../db";
import { hashToken } from "./session";

/** Creates a one-time activation/reset link valid for `days`. Returns the absolute URL. */
export async function createInviteLink(userId: string, purpose: "ACTIVATE" | "RESET" = "ACTIVATE", days = 7) {
  const token = randomBytes(32).toString("base64url");
  await db.inviteToken.create({
    data: { tokenHash: hashToken(token), userId, purpose, expiresAt: new Date(Date.now() + days * 86400_000) },
  });
  const base = process.env.APP_URL || "http://localhost:3000";
  return `${base}/activate?token=${token}`;
}
