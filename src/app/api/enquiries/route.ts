import { NextResponse } from "next/server";
import { Prisma, type StoredFile } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { sendEmail } from "@/lib/email";
import { enquiryReference } from "@/lib/ids";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp, handle, HttpError, jsonError, zodDetails } from "@/lib/http";
import { getCurrentUser } from "@/lib/auth/session";
import { saveUpload } from "@/lib/storage/files";
import { storage } from "@/lib/storage/driver";
import { checkUpload, UPLOAD_POLICIES } from "@/lib/storage/policy";
import { ENQUIRY_STATUS_LABEL, industryName } from "@/lib/taxonomy";
import { enquirySchema, HONEYPOT } from "@/components/site/commission/schema";

export const runtime = "nodejs";

const POLICY = UPLOAD_POLICIES.ENQUIRY_REFERENCE;
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;
const TEXT_FIELDS = [
  "projectName", "organisation", "contactName", "email", "phone", "industry", "discipline", "category", "problem", "description",
  "modellingWork", "simulationWork", "testingWork", "materialsConditions", "deadline", "budgetRange", "deliverables", "notes",
] as const;

/**
 * Public enquiry submission (multipart/form-data). Text fields + `files` (0..n reference files) + `consent=true`.
 * Nothing is confirmed by submitting: the enquiry enters NEW and waits for an authorised review.
 */
export const POST = handle(async (req: Request) => {
  const ip = await clientIp();
  if (!(await rateLimit(`enquiry:ip:${ip ?? "unknown"}`, 5, 3600))) {
    return jsonError(429, "Too many enquiries from this connection. Please try again later or email us directly.");
  }

  const ct = req.headers.get("content-type") ?? "";
  if (!ct.toLowerCase().startsWith("multipart/form-data")) throw new HttpError(415, "Expected multipart/form-data");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Malformed form submission");
  }

  // Honeypot: a filled-in hidden field means an automated submission.
  const trap = form.get(HONEYPOT);
  if (typeof trap === "string" && trap.trim() !== "") {
    await audit({ action: "enquiry.honeypot_rejected", entityType: "enquiry", ip });
    return jsonError(400, "Submission rejected");
  }

  const raw: Record<string, unknown> = {};
  for (const k of TEXT_FIELDS) {
    const v = form.get(k);
    if (typeof v === "string") raw[k] = v;
  }
  raw.consent = form.get("consent") === "true" || form.get("consent") === "on";
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) return jsonError(400, "Please check the highlighted fields", zodDetails(parsed.error));
  const data = parsed.data;

  // Files: enforce count, type and size limits before anything is written.
  const files = form.getAll("files").filter((f): f is File => typeof f !== "string" && f.size > 0);
  if (form.getAll("files").some((f) => typeof f === "string" && f !== "")) throw new HttpError(400, "Invalid file field");
  if (files.length > POLICY.maxFiles) throw new HttpError(400, `Attach at most ${POLICY.maxFiles} files`);
  let total = 0;
  for (const f of files) {
    const problem = checkUpload("ENQUIRY_REFERENCE", f.name, f.size);
    if (problem) throw new HttpError(400, `${f.name}: ${problem}`);
    total += f.size;
  }
  if (total > MAX_TOTAL_BYTES) throw new HttpError(400, "Total upload size exceeds 200 MB");

  const user = await getCurrentUser();
  const clientUserId = user?.role === "CLIENT" ? user.id : null;

  const saved: StoredFile[] = [];
  try {
    for (const f of files) saved.push(await saveUpload(f, { purpose: "ENQUIRY_REFERENCE", kind: "ENQUIRY_REFERENCE", uploadedById: clientUserId }));

    let enquiry: { id: string; reference: string } | null = null;
    for (let attempt = 0; attempt < 6 && !enquiry; attempt++) {
      const reference = enquiryReference();
      try {
        enquiry = await db.$transaction(async (tx) => {
          const e = await tx.enquiry.create({
            data: {
              reference,
              status: "NEW",
              projectName: data.projectName,
              organisation: data.organisation ?? null,
              contactName: data.contactName,
              email: data.email,
              phone: data.phone ?? null,
              industry: data.industry,
              discipline: data.discipline,
              category: data.category,
              problem: data.problem,
              description: data.description,
              modellingWork: data.modellingWork ?? null,
              simulationWork: data.simulationWork ?? null,
              testingWork: data.testingWork ?? null,
              materialsConditions: data.materialsConditions ?? null,
              deadline: data.deadline ?? null,
              budgetRange: data.budgetRange ?? null,
              deliverables: data.deliverables ?? null,
              notes: data.notes ?? null,
              feasibility: "NOT_ASSESSED",
              clientUserId,
              submittedIp: ip,
              files: { create: saved.map((f) => ({ fileId: f.id })) },
              events: { create: { type: "STATUS_CHANGE", toStatus: "NEW", body: "Enquiry submitted", internal: false, actorId: clientUserId } },
            },
            select: { id: true, reference: true },
          });
          return e;
        });
      } catch (err) {
        // Retry only on a reference collision.
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" && String(err.meta?.target ?? "").includes("reference")) continue;
        throw err;
      }
    }
    if (!enquiry) throw new Error("Could not allocate a unique enquiry reference");

    await audit({
      actorId: clientUserId,
      action: "enquiry.submitted",
      entityType: "enquiry",
      entityId: enquiry.id,
      metadata: { reference: enquiry.reference, files: saved.length, industry: data.industry },
      ip,
    });

    await notify(enquiry, data, saved.length);

    return NextResponse.json({ reference: enquiry.reference, status: ENQUIRY_STATUS_LABEL.NEW }, { status: 201 });
  } catch (err) {
    // Roll back stored bytes/rows if the enquiry could not be created.
    await Promise.all(
      saved.map(async (f) => {
        await storage().remove(f.key).catch(() => {});
        await db.storedFile.delete({ where: { id: f.id } }).catch(() => {});
      }),
    );
    throw err;
  }
});

async function notify(enquiry: { id: string; reference: string }, data: ReturnType<typeof enquirySchema.parse>, fileCount: number) {
  const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  try {
    await sendEmail(
      data.email,
      `We've received your brief — ${enquiry.reference}`,
      [
        `Hello ${data.contactName},`,
        "",
        `Thank you for your brief "${data.projectName}". Your enquiry reference is ${enquiry.reference}.`,
        "",
        "What happens next:",
        "1. Review — an engineer reviews your brief and reference files, and may ask for more information.",
        "2. Consultation — if the work looks like a fit, we arrange a consultation to agree requirements and scope.",
        "3. Quotation — you receive a written quotation with scope, assumptions, deliverables and timeline.",
        "",
        "Please note: nothing is confirmed until our team has reviewed your enquiry. Submitting a brief does not",
        "constitute acceptance of the work, a price, a feasibility assessment or a delivery date.",
        "",
        `You can check the status at any time: ${appUrl}/commission/status (use your reference and this email address).`,
        "",
        "— Natcadstudios",
      ].join("\n"),
    );

    const admins = await db.user.findMany({ where: { role: "ADMIN", active: true }, select: { email: true } });
    const body = [
      `New enquiry ${enquiry.reference}`,
      "",
      `Project: ${data.projectName}`,
      `Contact: ${data.contactName} <${data.email}>${data.organisation ? ` — ${data.organisation}` : ""}`,
      `Industry: ${industryName(data.industry)} · ${data.discipline} · ${data.category}`,
      `Budget: ${data.budgetRange ?? "not stated"} · Deadline: ${data.deadline ?? "not stated"}`,
      `Reference files: ${fileCount}`,
      "",
      `Review: ${appUrl}/app/enquiries/${enquiry.id}`,
    ].join("\n");
    for (const a of admins) await sendEmail(a.email, `New enquiry ${enquiry.reference}: ${data.projectName}`, body);
  } catch (err) {
    // Email is best-effort (recorded in email_outbox); the enquiry itself is already stored.
    console.error("[enquiries] notification failed", err);
  }
}
