import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp, handle, jsonError } from "@/lib/http";
import { ENQUIRY_STATUS_LABEL } from "@/lib/taxonomy";
import { REFERENCE_RE } from "@/components/site/commission/schema";

export const runtime = "nodejs";

const Body = z.object({
  reference: z.string().trim().toUpperCase().max(40),
  email: z.string().trim().toLowerCase().max(200),
});

const NOT_FOUND = "We couldn't find an enquiry matching that reference and email address.";

/** Public, generic explanation per status — never internal notes or assessment. */
const STATUS_HELP: Record<string, string> = {
  NEW: "Your brief has been received and is waiting for an engineer to review it.",
  UNDER_REVIEW: "An engineer is reviewing your brief and reference files.",
  INFO_REQUESTED: "We need a little more information — please check your email.",
  CONSULTATION: "A consultation is being arranged or has taken place.",
  QUOTATION_SENT: "A quotation has been sent to you by email.",
  AWAITING_APPROVAL: "We are waiting for your decision on the quotation.",
  APPROVED: "The work has been approved and is being set up as a project.",
  DECLINED: "This enquiry has been closed. Please check your email for details.",
  CONVERTED: "Your project has been commissioned. Sign in to your workspace to follow progress.",
};

/**
 * Status lookup by reference + email. Rate-limited per IP; the response for an unknown reference
 * and for a wrong email is identical so neither can be probed.
 */
export const POST = handle(async (req: Request) => {
  const ip = await clientIp();
  if (!(await rateLimit(`enquiry-status:ip:${ip ?? "unknown"}`, 10, 3600))) {
    return jsonError(429, "Too many lookups. Please try again later.");
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !REFERENCE_RE.test(parsed.data.reference)) return jsonError(404, NOT_FOUND);

  const enquiry = await db.enquiry.findUnique({ where: { reference: parsed.data.reference }, select: { email: true, status: true, reference: true } });
  if (!enquiry || enquiry.email.toLowerCase() !== parsed.data.email) return jsonError(404, NOT_FOUND);

  return NextResponse.json({
    reference: enquiry.reference,
    status: ENQUIRY_STATUS_LABEL[enquiry.status] ?? "In progress",
    help: STATUS_HELP[enquiry.status] ?? "",
  });
});
