import "server-only";
import type { Enquiry, EnquiryStatus, Prisma } from "@prisma/client";
import { db } from "../db";
import { HttpError } from "../http";
import { audit } from "../audit";
import { sendEmail } from "../email";
import { createInviteLink } from "../auth/invite";
import { canViewEnquiry } from "../auth/permissions";
import type { SessionUser } from "../auth/session";
import { ENQUIRY_STATUS_LABEL } from "../taxonomy";
import {
  checkStatusChange,
  conversionBlockers,
  DEFAULT_MILESTONES,
  deriveDraftRequirements,
  quotationResponseBlocker,
} from "./enquiry-rules";
import { formatMoney, quotationTotals, type LineItem } from "./engineering";

const appUrl = () => process.env.APP_URL || "http://localhost:3000";

/** Resolve an enquiry for the current user. Staff see it per permissions.ts; clients only their own. Else 404. */
export async function enquiryForUser(user: SessionUser, id: string): Promise<{ enquiry: Enquiry; staff: boolean }> {
  const enquiry = await db.enquiry.findUnique({ where: { id } });
  if (!enquiry) throw new HttpError(404, "Not found");
  if (user.role === "CLIENT") {
    const own = enquiry.clientUserId === user.id || enquiry.email.toLowerCase() === user.email.toLowerCase();
    if (!own) throw new HttpError(404, "Not found");
    return { enquiry, staff: false };
  }
  if (!(await canViewEnquiry(user, enquiry))) throw new HttpError(404, "Not found");
  return { enquiry, staff: true };
}

export async function staffEnquiry(user: SessionUser, id: string) {
  const r = await enquiryForUser(user, id);
  if (!r.staff) throw new HttpError(404, "Not found");
  return r.enquiry;
}

async function event(
  tx: Prisma.TransactionClient,
  data: { enquiryId: string; actorId: string | null; type: string; body?: string | null; internal: boolean; fromStatus?: string; toStatus?: string },
) {
  return tx.enquiryEvent.create({ data });
}

async function setStatus(
  tx: Prisma.TransactionClient,
  enquiry: Enquiry,
  to: EnquiryStatus,
  actorId: string,
  body?: string | null,
  extra: Prisma.EnquiryUpdateInput = {},
) {
  // Optimistic concurrency: only move from the status we validated against.
  const res = await tx.enquiry.updateMany({ where: { id: enquiry.id, status: enquiry.status }, data: { status: to, ...(extra as Prisma.EnquiryUpdateManyMutationInput) } });
  if (res.count !== 1) throw new HttpError(409, "The enquiry changed while you were working on it. Reload and try again.");
  await event(tx, {
    enquiryId: enquiry.id,
    actorId,
    type: "STATUS_CHANGE",
    fromStatus: enquiry.status,
    toStatus: to,
    body: body ?? null,
    // Status changes are part of the client-visible timeline; any reason text is shown too, so keep it client-appropriate.
    internal: false,
  });
}

export async function changeEnquiryStatus(user: SessionUser, id: string, to: EnquiryStatus, reason?: string | null) {
  const enquiry = await staffEnquiry(user, id);
  const quotations = await db.quotation.findMany({ where: { enquiryId: id }, select: { status: true } });
  const problem = checkStatusChange({ role: user.role, from: enquiry.status, to, quotations });
  if (problem) throw new HttpError(problem.status, problem.message);
  if (to === "DECLINED" && !reason) throw new HttpError(400, "Give a reason for declining.");
  const decision = to === "APPROVED" || to === "DECLINED";
  // An engineer triaging an unassigned enquiry claims it (otherwise they would lose access once it leaves NEW).
  const claim = user.role === "ENGINEER" && !enquiry.assigneeId;
  await db.$transaction(async (tx) => {
    await setStatus(tx, enquiry, to, user.id, reason, {
      ...(decision ? { decisionById: user.id, decisionAt: new Date(), declineReason: to === "DECLINED" ? reason : null } : {}),
      ...(claim ? { assigneeId: user.id } : {}),
    });
    if (claim) await event(tx, { enquiryId: id, actorId: user.id, type: "ASSIGNMENT", body: `Claimed by ${user.name} during triage`, internal: true });
  });
  await audit({ actorId: user.id, action: "enquiry.status_changed", entityType: "enquiry", entityId: id, metadata: { from: enquiry.status, to, reason: reason ?? null } });
  if (decision) {
    await sendEmail(
      enquiry.email,
      `Your enquiry ${enquiry.reference}: ${ENQUIRY_STATUS_LABEL[to]}`,
      to === "APPROVED"
        ? `Hello ${enquiry.contactName},\n\nYour engineering project "${enquiry.projectName}" (${enquiry.reference}) has been approved. We will be in touch shortly to set up your project workspace.\n\nNatcadstudios`
        : `Hello ${enquiry.contactName},\n\nThank you for your enquiry "${enquiry.projectName}" (${enquiry.reference}). Unfortunately we are unable to take it forward at this time.\n\nReason: ${reason}\n\nNatcadstudios`,
    );
  }
}

export async function addInternalNote(user: SessionUser, id: string, body: string) {
  await staffEnquiry(user, id);
  await db.enquiryEvent.create({ data: { enquiryId: id, actorId: user.id, type: "INTERNAL_NOTE", body, internal: true } });
  await audit({ actorId: user.id, action: "enquiry.note_added", entityType: "enquiry", entityId: id });
}

export async function assignEnquiry(user: SessionUser, id: string, assigneeId: string | null) {
  const enquiry = await staffEnquiry(user, id);
  if (user.role !== "ADMIN" && assigneeId !== user.id) throw new HttpError(403, "Engineers can only assign enquiries to themselves.");
  let name = "nobody";
  if (assigneeId) {
    const a = await db.user.findUnique({ where: { id: assigneeId } });
    if (!a || a.role === "CLIENT" || !a.active) throw new HttpError(400, "Assignee must be an active staff user.");
    name = a.name;
  }
  await db.$transaction([
    db.enquiry.update({ where: { id }, data: { assigneeId } }),
    db.enquiryEvent.create({ data: { enquiryId: id, actorId: user.id, type: "ASSIGNMENT", body: `Assigned to ${name}`, internal: true } }),
  ]);
  await audit({ actorId: user.id, action: "enquiry.assigned", entityType: "enquiry", entityId: id, metadata: { from: enquiry.assigneeId, to: assigneeId } });
}

export async function updateAssessment(
  user: SessionUser,
  id: string,
  data: { feasibility?: string | null; feasibilityNotes?: string | null; scopeSummary?: string | null },
) {
  const before = await staffEnquiry(user, id);
  await db.enquiry.update({ where: { id }, data });
  await db.enquiryEvent.create({ data: { enquiryId: id, actorId: user.id, type: "INTERNAL_NOTE", body: "Feasibility / scope assessment updated", internal: true } });
  await audit({
    actorId: user.id,
    action: "enquiry.assessment_updated",
    entityType: "enquiry",
    entityId: id,
    metadata: { previous: { feasibility: before.feasibility, scopeSummary: before.scopeSummary } },
  });
}

export async function requestInfo(user: SessionUser, id: string, message: string) {
  const enquiry = await staffEnquiry(user, id);
  if (enquiry.status !== "INFO_REQUESTED") {
    const problem = checkStatusChange({ role: user.role, from: enquiry.status, to: "INFO_REQUESTED", quotations: [], viaWorkflow: true });
    if (problem) throw new HttpError(problem.status, problem.message);
  }
  await db.$transaction(async (tx) => {
    if (enquiry.status !== "INFO_REQUESTED") await setStatus(tx, enquiry, "INFO_REQUESTED", user.id);
    await event(tx, { enquiryId: id, actorId: user.id, type: "INFO_REQUEST", body: message, internal: false });
  });
  const mail = await sendEmail(
    enquiry.email,
    `More information needed: ${enquiry.reference}`,
    `Hello ${enquiry.contactName},\n\nTo progress "${enquiry.projectName}" (${enquiry.reference}) our engineers need a little more information:\n\n${message}\n\nYou can reply from your workspace (${appUrl()}/app/enquiries/${id}) if you have an account, or by replying to this email.\n\nNatcadstudios`,
  );
  await audit({ actorId: user.id, action: "enquiry.info_requested", entityType: "enquiry", entityId: id, metadata: { email: mail } });
  return mail;
}

export async function clientReply(user: SessionUser, id: string, message: string) {
  const { enquiry, staff } = await enquiryForUser(user, id);
  if (staff) throw new HttpError(404, "Not found");
  if (enquiry.status === "CONVERTED" || enquiry.status === "DECLINED") throw new HttpError(409, "This enquiry is closed. Please use your project messages instead.");
  await db.$transaction(async (tx) => {
    await event(tx, { enquiryId: id, actorId: user.id, type: "CLIENT_REPLY", body: message, internal: false });
    if (!enquiry.clientUserId) await tx.enquiry.update({ where: { id }, data: { clientUserId: user.id } });
    if (enquiry.status === "INFO_REQUESTED") await setStatus(tx, enquiry, "UNDER_REVIEW", user.id, "Client replied to the information request");
  });
  if (enquiry.assigneeId) {
    const a = await db.user.findUnique({ where: { id: enquiry.assigneeId }, select: { email: true } });
    if (a) await sendEmail(a.email, `Client replied: ${enquiry.reference}`, `${user.name} replied on ${enquiry.reference}:\n\n${message}`);
  }
  await audit({ actorId: user.id, action: "enquiry.client_replied", entityType: "enquiry", entityId: id });
}

export async function scheduleConsultation(
  user: SessionUser,
  id: string,
  data: { scheduledAt: Date; durationMin: number; mode: string; location?: string | null; agenda?: string | null },
) {
  const enquiry = await staffEnquiry(user, id);
  if (enquiry.status === "CONVERTED" || enquiry.status === "DECLINED") throw new HttpError(409, "This enquiry is closed.");
  const moveTo = ["UNDER_REVIEW", "INFO_REQUESTED"].includes(enquiry.status) ? ("CONSULTATION" as const) : null;
  const when = data.scheduledAt.toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Europe/London" });
  const c = await db.$transaction(async (tx) => {
    const c = await tx.consultation.create({ data: { enquiryId: id, ...data, createdById: user.id } });
    if (moveTo) await setStatus(tx, enquiry, moveTo, user.id);
    await event(tx, {
      enquiryId: id,
      actorId: user.id,
      type: "CONSULTATION",
      body: `Consultation scheduled: ${when} (UK time), ${data.mode.replace("_", " ").toLowerCase()}, ${data.durationMin} min${data.location ? ` — ${data.location}` : ""}.${data.agenda ? `\nAgenda: ${data.agenda}` : ""}`,
      internal: false,
    });
    return c;
  });
  await sendEmail(
    enquiry.email,
    `Engineering consultation scheduled: ${enquiry.reference}`,
    `Hello ${enquiry.contactName},\n\nWe have scheduled an engineering consultation for "${enquiry.projectName}".\n\nWhen: ${when} (UK time)\nMode: ${data.mode}\nDuration: ${data.durationMin} minutes${data.location ? `\nWhere / link: ${data.location}` : ""}${data.agenda ? `\n\nAgenda:\n${data.agenda}` : ""}\n\nNatcadstudios`,
  );
  await audit({ actorId: user.id, action: "consultation.scheduled", entityType: "consultation", entityId: c.id, metadata: { enquiryId: id } });
  return c;
}

export async function updateConsultation(user: SessionUser, id: string, cid: string, data: { status?: string; outcome?: string | null }) {
  await staffEnquiry(user, id);
  const c = await db.consultation.findFirst({ where: { id: cid, enquiryId: id } });
  if (!c) throw new HttpError(404, "Not found");
  await db.$transaction([
    db.consultation.update({ where: { id: cid }, data }),
    db.enquiryEvent.create({
      data: {
        enquiryId: id,
        actorId: user.id,
        type: "CONSULTATION",
        body: `Consultation ${data.status ? data.status.toLowerCase() : "updated"}${data.outcome ? `. Outcome: ${data.outcome}` : ""}`,
        internal: true,
      },
    }),
  ]);
  await audit({ actorId: user.id, action: "consultation.updated", entityType: "consultation", entityId: cid, metadata: { previous: { status: c.status, outcome: c.outcome } } });
}

// ── Quotations ──────────────────────────────────────────────────

export type QuotationInput = {
  currency: string;
  lineItems: LineItem[];
  estimatedCostMinor: number | null;
  timelineWeeks: number | null;
  scope: string;
  assumptions: string | null;
  exclusions: string | null;
  validUntil: Date | null;
};

function quotationData(q: QuotationInput) {
  const { totalMinor } = quotationTotals(q.lineItems, q.estimatedCostMinor);
  return {
    currency: q.currency,
    lineItems: q.lineItems.map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPriceMinor })),
    totalMinor,
    estimatedCostMinor: q.estimatedCostMinor,
    timelineWeeks: q.timelineWeeks,
    scope: q.scope,
    assumptions: q.assumptions,
    exclusions: q.exclusions,
    validUntil: q.validUntil,
  };
}

/** Create a new quotation version (DRAFT). Versions are immutable once sent. */
export async function createQuotation(user: SessionUser, id: string, q: QuotationInput) {
  const enquiry = await staffEnquiry(user, id);
  if (enquiry.status === "CONVERTED" || enquiry.status === "DECLINED") throw new HttpError(409, "This enquiry is closed.");
  for (let attempt = 0; attempt < 3; attempt++) {
    const last = await db.quotation.findFirst({ where: { enquiryId: id }, orderBy: { version: "desc" }, select: { version: true } });
    try {
      const created = await db.quotation.create({ data: { enquiryId: id, version: (last?.version ?? 0) + 1, createdById: user.id, ...quotationData(q) } });
      await db.enquiryEvent.create({ data: { enquiryId: id, actorId: user.id, type: "QUOTATION", body: `Quotation v${created.version} drafted`, internal: true } });
      await audit({ actorId: user.id, action: "quotation.created", entityType: "quotation", entityId: created.id, metadata: { enquiryId: id, version: created.version, totalMinor: created.totalMinor } });
      return created;
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  throw new HttpError(409, "Could not allocate a quotation version, try again.");
}

export async function updateQuotation(user: SessionUser, id: string, qid: string, q: QuotationInput) {
  await staffEnquiry(user, id);
  const existing = await db.quotation.findFirst({ where: { id: qid, enquiryId: id } });
  if (!existing) throw new HttpError(404, "Not found");
  if (existing.status !== "DRAFT") throw new HttpError(409, "Only draft quotations can be edited. Create a new version instead.");
  await db.quotation.update({ where: { id: qid }, data: quotationData(q) });
  await audit({
    actorId: user.id,
    action: "quotation.updated",
    entityType: "quotation",
    entityId: qid,
    metadata: { previous: { totalMinor: existing.totalMinor, lineItems: existing.lineItems, estimatedCostMinor: existing.estimatedCostMinor, timelineWeeks: existing.timelineWeeks } },
  });
}

/** Send a draft quotation to the client. Administrator authorisation required (it is a commercial commitment). */
export async function sendQuotation(user: SessionUser, id: string, qid: string) {
  const enquiry = await staffEnquiry(user, id);
  if (user.role !== "ADMIN") throw new HttpError(403, "Only an administrator can authorise and send a quotation.");
  const q = await db.quotation.findFirst({ where: { id: qid, enquiryId: id } });
  if (!q) throw new HttpError(404, "Not found");
  if (q.status !== "DRAFT") throw new HttpError(409, "This quotation has already been sent.");
  if (q.totalMinor <= 0) throw new HttpError(400, "The quotation total must be greater than zero.");
  if (q.validUntil && q.validUntil < new Date()) throw new HttpError(400, "The valid-until date is in the past.");
  let move: EnquiryStatus | null = null;
  if (enquiry.status !== "QUOTATION_SENT") {
    const problem = checkStatusChange({ role: user.role, from: enquiry.status, to: "QUOTATION_SENT", quotations: [], viaWorkflow: true });
    if (problem) throw new HttpError(problem.status, `${problem.message} Move the enquiry to Under review first.`);
    move = "QUOTATION_SENT";
  }
  await db.$transaction(async (tx) => {
    await tx.quotation.updateMany({ where: { enquiryId: id, status: "SENT", id: { not: qid } }, data: { status: "WITHDRAWN" } });
    await tx.quotation.update({ where: { id: qid }, data: { status: "SENT", sentAt: new Date(), authorisedById: user.id } });
    if (move) await setStatus(tx, enquiry, move, user.id);
    await event(tx, { enquiryId: id, actorId: user.id, type: "QUOTATION", body: `Quotation v${q.version} sent: ${formatMoney(q.totalMinor, q.currency)}${q.timelineWeeks ? `, ${q.timelineWeeks} weeks` : ""}`, internal: false });
  });
  const mail = await sendEmail(
    enquiry.email,
    `Quotation for ${enquiry.projectName} (${enquiry.reference})`,
    `Hello ${enquiry.contactName},\n\nPlease find our quotation v${q.version} for "${enquiry.projectName}".\n\nTotal: ${formatMoney(q.totalMinor, q.currency)} (excl. VAT unless stated)\n${q.timelineWeeks ? `Estimated timeline: ${q.timelineWeeks} weeks\n` : ""}${q.validUntil ? `Valid until: ${q.validUntil.toDateString()}\n` : ""}\nScope:\n${q.scope}\n${q.assumptions ? `\nAssumptions:\n${q.assumptions}\n` : ""}${q.exclusions ? `\nExclusions:\n${q.exclusions}\n` : ""}\nYou can review and accept or decline it in your workspace: ${appUrl()}/app/enquiries/${id}\n\nNatcadstudios`,
  );
  await audit({ actorId: user.id, action: "quotation.sent", entityType: "quotation", entityId: qid, metadata: { enquiryId: id, version: q.version, email: mail } });
  return mail;
}

/**
 * Record the client's response. The client may respond in the workspace; staff may record a response
 * received by other means (it is attributed to them). Acceptance never approves the enquiry by itself.
 */
export async function respondToQuotation(user: SessionUser, id: string, qid: string, decision: "ACCEPTED" | "REJECTED", comment?: string | null) {
  const { enquiry, staff } = await enquiryForUser(user, id);
  const q = await db.quotation.findFirst({ where: { id: qid, enquiryId: id } });
  if (!q) throw new HttpError(404, "Not found");
  if (!staff && !["SENT", "ACCEPTED", "REJECTED"].includes(q.status)) throw new HttpError(404, "Not found");
  const blocker = quotationResponseBlocker(q);
  if (blocker) throw new HttpError(409, blocker);
  const who = staff ? `recorded by ${user.name} on behalf of the client` : `by ${user.name}`;
  await db.$transaction(async (tx) => {
    const res = await tx.quotation.updateMany({ where: { id: qid, status: "SENT" }, data: { status: decision, respondedAt: new Date() } });
    if (res.count !== 1) throw new HttpError(409, "This quotation is not awaiting a response.");
    if (!staff && !enquiry.clientUserId) await tx.enquiry.update({ where: { id }, data: { clientUserId: user.id } });
    await event(tx, {
      enquiryId: id,
      actorId: user.id,
      type: staff ? "QUOTATION" : "CLIENT_REPLY",
      body: `Quotation v${q.version} ${decision === "ACCEPTED" ? "accepted" : "declined"} ${who}.${comment ? `\n${comment}` : ""}`,
      internal: false,
    });
    const target: EnquiryStatus = decision === "ACCEPTED" ? "AWAITING_APPROVAL" : "UNDER_REVIEW";
    if (enquiry.status === "QUOTATION_SENT") await setStatus(tx, enquiry, target, user.id);
  });
  await audit({ actorId: user.id, action: `quotation.${decision.toLowerCase()}`, entityType: "quotation", entityId: qid, metadata: { enquiryId: id, recordedByStaff: staff } });
  const notify = enquiry.assigneeId ? await db.user.findUnique({ where: { id: enquiry.assigneeId }, select: { email: true } }) : null;
  if (notify) await sendEmail(notify.email, `Quotation ${decision.toLowerCase()}: ${enquiry.reference}`, `Quotation v${q.version} for ${enquiry.reference} was ${decision.toLowerCase()} ${who}.`);
}

// ── Conversion ──────────────────────────────────────────────────

async function nextProjectCode(tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<{ n: number | null }[]>`SELECT MAX(CAST(SUBSTRING(code FROM 5) AS INTEGER)) AS n FROM projects WHERE code ~ '^NCP-[0-9]+$'`;
  const n = Number(rows[0]?.n ?? 0) + 1;
  return `NCP-${String(n).padStart(4, "0")}`;
}

export type ConvertInput = { leadId: string; engineerIds: string[]; name?: string | null; startDate?: Date | null; dueDate?: Date | null };

export async function convertEnquiry(user: SessionUser, id: string, input: ConvertInput) {
  const enquiry = await staffEnquiry(user, id);
  const [quotations, existingProject, lead, existingClient, files] = await Promise.all([
    db.quotation.findMany({ where: { enquiryId: id }, orderBy: { version: "desc" } }),
    db.project.findUnique({ where: { enquiryId: id }, select: { id: true } }),
    db.user.findUnique({ where: { id: input.leadId }, select: { id: true, role: true, active: true, email: true, name: true } }),
    db.user.findUnique({ where: { email: enquiry.email.toLowerCase() } }),
    db.enquiryFile.findMany({ where: { enquiryId: id }, select: { fileId: true } }),
  ]);
  const blockers = conversionBlockers({
    role: user.role,
    status: enquiry.status,
    quotations,
    hasProject: Boolean(existingProject),
    lead: lead ?? null,
    existingClient,
  });
  const engineers = input.engineerIds.length
    ? await db.user.findMany({ where: { id: { in: input.engineerIds } }, select: { id: true, role: true, active: true } })
    : [];
  if (engineers.length !== new Set(input.engineerIds).size || engineers.some((e) => e.role === "CLIENT" || !e.active))
    blockers.push("Engineers must be active staff users.");
  if (blockers.length) throw new HttpError(409, blockers.join(" "));

  const accepted = quotations.find((q) => q.status === "ACCEPTED")!;
  const start = input.startDate ?? new Date();
  const due = input.dueDate ?? (accepted.timelineWeeks ? new Date(start.getTime() + accepted.timelineWeeks * 7 * 86400_000) : null);
  const drafts = deriveDraftRequirements(enquiry);
  const engineerIds = [...new Set(input.engineerIds)].filter((e) => e !== input.leadId);

  let created: { project: { id: string; code: string }; clientId: string; clientCreated: boolean } | null = null;
  for (let attempt = 0; attempt < 4 && !created; attempt++) {
    try {
      created = await db.$transaction(async (tx) => {
        const code = await nextProjectCode(tx);
        let client = existingClient;
        let clientCreated = false;
        if (!client) {
          client = await tx.user.create({
            data: { email: enquiry.email.toLowerCase(), name: enquiry.contactName, role: "CLIENT", organisation: enquiry.organisation, phone: enquiry.phone, passwordHash: null },
          });
          clientCreated = true;
        }
        const project = await tx.project.create({
          data: {
            code,
            name: input.name || enquiry.projectName,
            summary: enquiry.problem,
            status: "PLANNING",
            industry: enquiry.industry,
            discipline: enquiry.discipline,
            clientOrg: enquiry.organisation,
            scope: accepted.scope || enquiry.scopeSummary,
            startDate: start,
            dueDate: due,
            enquiryId: enquiry.id,
          },
        });
        await tx.projectMember.createMany({
          data: [
            { projectId: project.id, userId: client.id, role: "CLIENT" as const },
            { projectId: project.id, userId: input.leadId, role: "LEAD" as const },
            ...engineerIds.map((uid) => ({ projectId: project.id, userId: uid, role: "ENGINEER" as const })),
          ],
          skipDuplicates: true,
        });
        if (files.length) await tx.storedFile.updateMany({ where: { id: { in: files.map((f) => f.fileId) } }, data: { projectId: project.id } });
        await tx.milestone.createMany({ data: DEFAULT_MILESTONES.map((title, i) => ({ projectId: project.id, title, sortOrder: i })) });
        await tx.requirement.createMany({
          data: drafts.map((d, i) => ({
            projectId: project.id,
            code: `REQ-${String(i + 1).padStart(3, "0")}`,
            title: d.title.slice(0, 200),
            description: d.description,
            category: d.category,
            status: "DRAFT",
            priority: "SHOULD",
          })),
        });
        await tx.projectUpdate.create({
          data: { projectId: project.id, authorId: user.id, title: "Project commissioned", body: `Commissioned from enquiry ${enquiry.reference} (quotation v${accepted.version}).`, internal: false },
        });
        const res = await tx.enquiry.updateMany({ where: { id: enquiry.id, status: "APPROVED" }, data: { status: "CONVERTED", clientUserId: client.id } });
        if (res.count !== 1) throw new HttpError(409, "The enquiry changed while converting. Reload and try again.");
        await tx.enquiryEvent.createMany({
          data: [
            { enquiryId: id, actorId: user.id, type: "STATUS_CHANGE", fromStatus: "APPROVED", toStatus: "CONVERTED", internal: false },
            { enquiryId: id, actorId: user.id, type: "CONVERSION", body: `Commissioned as project ${code}.`, internal: false },
          ],
        });
        return { project: { id: project.id, code }, clientId: client.id, clientCreated };
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e; // retry on project code collision
    }
  }
  if (!created) throw new HttpError(409, "Could not allocate a project code, try again.");

  const clientUser = await db.user.findUniqueOrThrow({ where: { id: created.clientId } });
  let inviteUrl: string | null = null;
  if (!clientUser.passwordHash) inviteUrl = await createInviteLink(clientUser.id, "ACTIVATE", 14);
  const mail = await sendEmail(
    clientUser.email,
    `Your project ${created.project.code} is commissioned`,
    `Hello ${clientUser.name},\n\nYour engineering project "${input.name || enquiry.projectName}" is now commissioned as ${created.project.code}.\n\n${
      inviteUrl ? `Activate your workspace account (link valid for 14 days):\n${inviteUrl}\n\n` : `Sign in to your workspace: ${appUrl()}/login\n\n`
    }Natcadstudios`,
  );
  await audit({
    actorId: user.id,
    action: "enquiry.converted",
    entityType: "project",
    entityId: created.project.id,
    metadata: { enquiryId: id, code: created.project.code, clientUserId: created.clientId, clientCreated: created.clientCreated, inviteIssued: Boolean(inviteUrl), email: mail },
  });
  return { ...created, inviteUrl, email: mail };
}
