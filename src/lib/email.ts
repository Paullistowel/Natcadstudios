import nodemailer from "nodemailer";
import { db } from "./db";

export function emailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST);
}

/**
 * Sends an email when SMTP is configured. Every attempt is recorded in email_outbox,
 * so the admin can see exactly which notifications were (or were not) delivered.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<"SENT" | "SKIPPED_NOT_CONFIGURED" | "FAILED"> {
  if (!emailConfigured()) {
    await db.emailOutbox.create({ data: { to, subject, text, status: "SKIPPED_NOT_CONFIGURED" } });
    return "SKIPPED_NOT_CONFIGURED";
  }
  try {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await transport.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
    await db.emailOutbox.create({ data: { to, subject, text, status: "SENT" } });
    return "SENT";
  } catch (err) {
    await db.emailOutbox.create({ data: { to, subject, text, status: "FAILED", error: String(err) } });
    return "FAILED";
  }
}
