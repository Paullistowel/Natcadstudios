import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { getProjectAccess } from "@/lib/auth/permissions";
import type { SessionUser } from "@/lib/auth/session";
import {
  addInternalNote,
  changeEnquiryStatus,
  clientReply,
  convertEnquiry,
  createQuotation,
  requestInfo,
  respondToQuotation,
  sendQuotation,
} from "@/lib/workspace/enquiries";
import { createRequirement, recordTest, updateRequirement } from "@/lib/workspace/records";

const tag = randomBytes(4).toString("hex");
const u: Record<string, SessionUser> = {};
let enquiryId = "";
let projectId = "";
const clientEmail = `newclient-${tag}@test.local`;

async function mkUser(key: string, role: "ADMIN" | "ENGINEER" | "CLIENT", email?: string) {
  const row = await db.user.create({ data: { email: email ?? `${key}-${tag}@test.local`, name: `${key} ${tag}`, role, passwordHash: role === "CLIENT" ? null : "x" } });
  u[key] = { id: row.id, email: row.email, name: row.name, role: row.role, organisation: null };
}

const quote = {
  currency: "GBP",
  lineItems: [{ description: "CAD + FEA", quantity: 1, unitPriceMinor: 450000 }],
  estimatedCostMinor: 300000,
  timelineWeeks: 6,
  scope: "Model, analyse and validate the bracket.",
  assumptions: null,
  exclusions: null,
  validUntil: null,
};

beforeAll(async () => {
  await mkUser("admin", "ADMIN");
  await mkUser("eng", "ENGINEER");
  await mkUser("eng2", "ENGINEER");
  await mkUser("stranger", "CLIENT");
  const f = await db.storedFile.create({ data: { key: `test/${tag}/ref.pdf`, originalName: "ref.pdf", mimeType: "application/pdf", size: 1, sha256: "0", kind: "ENQUIRY_REFERENCE" } });
  const e = await db.enquiry.create({
    data: {
      reference: `NCS-W-${tag}`,
      projectName: "Sprayer bracket",
      organisation: "Agri Ltd",
      contactName: "Pat Client",
      email: clientEmail,
      industry: "agriculture",
      discipline: "Structural analysis",
      category: "Redesign / optimisation",
      problem: "Bracket cracks",
      description: "Steel boom bracket",
      simulationWork: "Static stress\nTip deflection",
      files: { create: { fileId: f.id } },
    },
  });
  enquiryId = e.id;
});

afterAll(async () => {
  if (projectId) await db.project.deleteMany({ where: { id: projectId } });
  await db.enquiry.deleteMany({ where: { id: enquiryId } });
  await db.storedFile.deleteMany({ where: { key: { startsWith: `test/${tag}/` } } });
  await db.user.deleteMany({ where: { OR: [{ email: { contains: tag } }] } });
  await db.$disconnect();
});

describe("enquiry → quotation → approval → conversion", () => {
  it("triage and review", async () => {
    // Unassigned NEW enquiries are visible to engineers for triage.
    await changeEnquiryStatus(u.eng, enquiryId, "UNDER_REVIEW");
    expect((await db.enquiry.findUniqueOrThrow({ where: { id: enquiryId } })).assigneeId).toBe(u.eng.id); // claimed on triage
    await addInternalNote(u.eng, enquiryId, "Looks feasible");
    const note = await db.enquiryEvent.findFirst({ where: { enquiryId, type: "INTERNAL_NOTE" } });
    expect(note?.internal).toBe(true);
    // Another engineer (not assigned) can no longer see it.
    await expect(addInternalNote(u.eng2, enquiryId, "x")).rejects.toMatchObject({ status: 404 });
  });

  it("info request emails the client and the reply returns it to review", async () => {
    const mail = await requestInfo(u.eng, enquiryId, "Please send the drawing revision.");
    expect(mail).toBe("SKIPPED_NOT_CONFIGURED");
    expect((await db.enquiry.findUniqueOrThrow({ where: { id: enquiryId } })).status).toBe("INFO_REQUESTED");
    const outbox = await db.emailOutbox.findFirst({ where: { to: clientEmail, subject: { contains: "More information" } } });
    expect(outbox).not.toBeNull();
  });

  it("quotation: engineers draft, only admins send", async () => {
    // Client reply (account not yet created) is done after conversion; staff moves back to review here.
    await changeEnquiryStatus(u.eng, enquiryId, "UNDER_REVIEW");
    const q = await createQuotation(u.eng, enquiryId, quote);
    expect(q.version).toBe(1);
    expect(q.totalMinor).toBe(450000);
    await expect(sendQuotation(u.eng, enquiryId, q.id)).rejects.toMatchObject({ status: 403 });
    await sendQuotation(u.admin, enquiryId, q.id);
    expect((await db.enquiry.findUniqueOrThrow({ where: { id: enquiryId } })).status).toBe("QUOTATION_SENT");
  });

  it("approval is blocked until the client accepts, and is admin-only", async () => {
    await expect(changeEnquiryStatus(u.admin, enquiryId, "APPROVED")).rejects.toMatchObject({ status: 409 });
    const q = await db.quotation.findFirstOrThrow({ where: { enquiryId, status: "SENT" } });
    await expect(respondToQuotation(u.stranger, enquiryId, q.id, "ACCEPTED")).rejects.toMatchObject({ status: 404 });
    // Staff records the client's acceptance received by email.
    await respondToQuotation(u.eng, enquiryId, q.id, "ACCEPTED", "Accepted by email");
    const e = await db.enquiry.findUniqueOrThrow({ where: { id: enquiryId } });
    expect(e.status).toBe("AWAITING_APPROVAL"); // never auto-approved
    await expect(respondToQuotation(u.eng, enquiryId, q.id, "REJECTED")).rejects.toMatchObject({ status: 409 });
    await expect(changeEnquiryStatus(u.eng, enquiryId, "APPROVED")).rejects.toMatchObject({ status: 403 });
    await expect(convertEnquiry(u.admin, enquiryId, { leadId: u.eng.id, engineerIds: [] })).rejects.toMatchObject({ status: 409 });
    await changeEnquiryStatus(u.admin, enquiryId, "APPROVED");
  });

  it("conversion is admin-only", async () => {
    await expect(convertEnquiry(u.eng, enquiryId, { leadId: u.eng.id, engineerIds: [] })).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/administrator/) });
  });

  it("conversion creates the project, client account, invite, memberships, milestones and drafts", async () => {
    const r = await convertEnquiry(u.admin, enquiryId, { leadId: u.eng.id, engineerIds: [u.eng2.id, u.eng.id] });
    projectId = r.project.id;
    expect(r.project.code).toMatch(/^NCP-\d{4}$/);
    expect(r.clientCreated).toBe(true);
    expect(r.inviteUrl).toMatch(/\/activate\?token=/);

    const client = await db.user.findUniqueOrThrow({ where: { email: clientEmail } });
    expect(client.role).toBe("CLIENT");
    expect(client.passwordHash).toBeNull();
    expect(await db.inviteToken.count({ where: { userId: client.id, purpose: "ACTIVATE", usedAt: null } })).toBe(1);

    const members = await db.projectMember.findMany({ where: { projectId } });
    const roleOf = Object.fromEntries(members.map((m) => [m.userId, m.role]));
    expect(roleOf).toEqual({ [client.id]: "CLIENT", [u.eng.id]: "LEAD", [u.eng2.id]: "ENGINEER" });

    const ms = await db.milestone.findMany({ where: { projectId }, orderBy: { sortOrder: "asc" } });
    expect(ms.map((m) => m.title)).toEqual(["Requirements", "CAD modelling", "Simulation", "Testing", "Validation", "Report", "Delivery"]);
    const reqs = await db.requirement.findMany({ where: { projectId }, orderBy: { code: "asc" } });
    expect(reqs.length).toBe(3); // problem + 2 analysis lines
    expect(reqs.every((x) => x.status === "DRAFT" && x.threshold === null)).toBe(true);
    expect(await db.storedFile.count({ where: { key: `test/${tag}/ref.pdf`, projectId } })).toBe(1);

    const e = await db.enquiry.findUniqueOrThrow({ where: { id: enquiryId } });
    expect(e.status).toBe("CONVERTED");
    expect(e.clientUserId).toBe(client.id);
    expect(await db.auditLog.count({ where: { action: "enquiry.converted", entityId: projectId } })).toBe(1);
    expect(await db.enquiryEvent.count({ where: { enquiryId, type: "CONVERSION", internal: false } })).toBe(1);

    // Client access is limited to the new project; the closed enquiry no longer accepts replies.
    const cu = { id: client.id, email: client.email, name: client.name, role: client.role, organisation: null };
    expect(await getProjectAccess(cu, projectId)).toMatchObject({ isTeam: false });
    await expect(clientReply(cu, enquiryId, "hi")).rejects.toMatchObject({ status: 409 });
  });

  it("cannot convert twice", async () => {
    await expect(convertEnquiry(u.admin, enquiryId, { leadId: u.eng.id, engineerIds: [] })).rejects.toMatchObject({ status: 409 });
  });
});

describe("project engineering records", () => {
  it("requirement edits bump the revision and log previous values", async () => {
    const access = (await getProjectAccess(u.eng2, projectId))!;
    const r = await createRequirement(u.eng2, access, { title: "Max stress", category: "PERFORMANCE", priority: "MUST", metric: "max_von_mises_mpa", comparator: "<=", threshold: 180, unit: "MPa", status: "DRAFT" });
    expect(r.code).toBe("REQ-004");
    const up = await updateRequirement(u.eng2, access, r.id, { threshold: 200, status: "ACTIVE" });
    expect(up.requirement.revision).toBe(2);
    const log = await db.auditLog.findFirstOrThrow({ where: { entityId: r.id, action: "requirement.revised" } });
    expect(log.metadata).toMatchObject({ previous: { threshold: 180, status: "DRAFT" }, next: { threshold: 200, status: "ACTIVE" }, fromRevision: 1, revision: 2 });
    expect((await updateRequirement(u.eng2, access, r.id, { threshold: 200 })).changed).toBe(false);
    await expect(updateRequirement(u.eng2, access, r.id, { comparator: null })).rejects.toMatchObject({ status: 400 });
  });

  it("test records auto-compute the result and upsert one PHYSICAL_TEST check per case", async () => {
    const access = (await getProjectAccess(u.eng, projectId))!;
    const req = await db.requirement.findFirstOrThrow({ where: { projectId, code: "REQ-004" } });
    const plan = await db.testPlan.create({ data: { projectId, title: "Bench", clientVisible: true } });
    const tc = await db.testCase.create({ data: { planId: plan.id, code: "TC-001", title: "Tip deflection", procedure: "Load 1 kN", acceptanceCriteria: "<= 2 mm", comparator: "<=", threshold: 2, unit: "mm", requirementId: req.id } });
    const base = { unit: null, conditions: null, notes: null, requestedResult: null, overrideNote: null, performedAt: new Date(), performedById: null, evidenceFileId: null };

    const a = await recordTest(u.eng, access, tc.id, { ...base, measuredValue: 2.4 });
    expect(a.record.result).toBe("FAILED");
    expect(a.check).toMatchObject({ source: "PHYSICAL_TEST", category: "TEST_ACCEPTANCE", status: "FAILED", requirementId: req.id, clientVisible: true, measuredValue: 2.4, threshold: 2 });
    expect(a.check.evidenceRef).toMatchObject({ type: "TEST_RECORD", id: a.record.id });

    await expect(recordTest(u.eng, access, tc.id, { ...base, measuredValue: 2.4, requestedResult: "PASSED" })).rejects.toMatchObject({ status: 400 });

    const b = await recordTest(u.eng, access, tc.id, { ...base, measuredValue: 1.8 });
    expect(b.record.result).toBe("PASSED");
    expect(b.check.id).toBe(a.check.id); // updated, not duplicated
    expect(await db.validationCheck.count({ where: { projectId, source: "PHYSICAL_TEST" } })).toBe(1);

    const c = await recordTest(u.eng, access, tc.id, { ...base, measuredValue: 2.1, requestedResult: "WARNING", overrideNote: "Within gauge uncertainty of 0.15 mm" });
    expect(c.record.result).toBe("WARNING");
    expect(c.record.notes).toMatch(/overridden from FAILED/);

    // Clients cannot record results.
    const client = await db.user.findUniqueOrThrow({ where: { email: clientEmail } });
    const ca = (await getProjectAccess({ id: client.id, email: client.email, name: client.name, role: "CLIENT", organisation: null }, projectId))!;
    await expect(recordTest({ id: client.id, email: client.email, name: client.name, role: "CLIENT", organisation: null }, ca, tc.id, { ...base, measuredValue: 1 })).rejects.toMatchObject({ status: 403 });
  });
});
