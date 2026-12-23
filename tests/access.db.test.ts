import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { enquiriesWhere, getProjectAccess, requireProjectAccess, visibleProjectsWhere } from "@/lib/auth/permissions";
import type { SessionUser } from "@/lib/auth/session";
import { canReadFile } from "@/lib/storage/files";
import { enquiryForUser } from "@/lib/workspace/enquiries";
import { checksWhere, deliverablesWhere, messagesWhere, reportsWhere, requirementsWhere, testPlansWhere, updatesWhere } from "@/lib/workspace/visibility";

const tag = randomBytes(4).toString("hex");
const u: Record<string, SessionUser> = {};
let projectA = "";
let projectB = "";
let enquiryA = "";
const fileIds: Record<string, string> = {};

async function mkUser(key: string, role: "ADMIN" | "ENGINEER" | "CLIENT") {
  const row = await db.user.create({ data: { email: `${key}-${tag}@test.local`, name: `${key} ${tag}`, role } });
  u[key] = { id: row.id, email: row.email, name: row.name, role: row.role, organisation: null };
}

async function mkFile(key: string, projectId: string) {
  const f = await db.storedFile.create({ data: { key: `test/${tag}/${key}`, originalName: `${key}.pdf`, mimeType: "application/pdf", size: 1, sha256: "0", kind: key.startsWith("del") ? "DELIVERABLE" : "REPORT", projectId } });
  fileIds[key] = f.id;
  return f.id;
}

beforeAll(async () => {
  await mkUser("admin", "ADMIN");
  await mkUser("lead", "ENGINEER");
  await mkUser("eng", "ENGINEER");
  await mkUser("outsider", "ENGINEER");
  await mkUser("client", "CLIENT");
  await mkUser("viewer", "CLIENT");
  await mkUser("other", "CLIENT");

  const a = await db.project.create({ data: { code: `T-${tag}-A`, name: "A", industry: "agriculture", discipline: "x" } });
  const b = await db.project.create({ data: { code: `T-${tag}-B`, name: "B", industry: "agriculture", discipline: "x" } });
  projectA = a.id;
  projectB = b.id;
  await db.projectMember.createMany({
    data: [
      { projectId: a.id, userId: u.lead.id, role: "LEAD" },
      { projectId: a.id, userId: u.eng.id, role: "ENGINEER" },
      { projectId: a.id, userId: u.client.id, role: "CLIENT" },
      { projectId: a.id, userId: u.viewer.id, role: "CLIENT_VIEWER" },
      { projectId: b.id, userId: u.other.id, role: "CLIENT" },
    ],
  });
  await db.message.createMany({
    data: [
      { projectId: a.id, authorId: u.lead.id, body: "public", internal: false },
      { projectId: a.id, authorId: u.lead.id, body: "secret", internal: true },
    ],
  });
  await db.projectUpdate.createMany({ data: [{ projectId: a.id, title: "pub", body: "x" }, { projectId: a.id, title: "int", body: "x", internal: true }] });
  await db.deliverable.create({ data: { projectId: a.id, title: "released", fileId: await mkFile("del-released", a.id), released: true, releasedAt: new Date() } });
  await db.deliverable.create({ data: { projectId: a.id, title: "unreleased", fileId: await mkFile("del-unreleased", a.id) } });
  await db.report.create({ data: { projectId: a.id, title: "draft", status: "DRAFT", sources: {}, fileId: await mkFile("rep-draft", a.id) } });
  await db.report.create({ data: { projectId: a.id, title: "approved", status: "APPROVED", sources: {}, fileId: await mkFile("rep-approved", a.id) } });
  await db.report.create({ data: { projectId: a.id, title: "released", status: "RELEASED", sources: {}, fileId: await mkFile("rep-released", a.id) } });
  await db.requirement.createMany({ data: [{ projectId: a.id, code: "REQ-001", title: "d", status: "DRAFT" }, { projectId: a.id, code: "REQ-002", title: "a", status: "ACTIVE" }] });
  await db.testPlan.createMany({ data: [{ projectId: a.id, title: "visible", clientVisible: true }, { projectId: a.id, title: "hidden", clientVisible: false }] });
  await db.validationCheck.createMany({
    data: [
      { projectId: a.id, name: "visible", category: "REQUIREMENT", source: "SOLVER", clientVisible: true },
      { projectId: a.id, name: "hidden", category: "REQUIREMENT", source: "SOLVER", clientVisible: false },
    ],
  });
  const e = await db.enquiry.create({
    data: { reference: `NCS-T-${tag}`, projectName: "E", contactName: "C", email: u.client.email, industry: "agriculture", discipline: "x", category: "x", problem: "p", description: "d", assigneeId: u.eng.id, status: "UNDER_REVIEW" },
  });
  enquiryA = e.id;
});

afterAll(async () => {
  await db.enquiry.deleteMany({ where: { reference: { contains: tag } } });
  await db.project.deleteMany({ where: { id: { in: [projectA, projectB] } } });
  await db.storedFile.deleteMany({ where: { key: { startsWith: `test/${tag}/` } } });
  await db.user.deleteMany({ where: { email: { contains: tag } } });
  await db.$disconnect();
});

describe("project access per role", () => {
  it("admin: full access to every project", async () => {
    const a = await getProjectAccess(u.admin, projectB);
    expect(a).toMatchObject({ isTeam: true, canEdit: true, canManage: true });
  });
  it("lead: team, edit and manage", async () => {
    expect(await getProjectAccess(u.lead, projectA)).toMatchObject({ role: "LEAD", isTeam: true, canEdit: true, canManage: true });
  });
  it("engineer: team and edit, but not manage", async () => {
    expect(await getProjectAccess(u.eng, projectA)).toMatchObject({ role: "ENGINEER", isTeam: true, canEdit: true, canManage: false });
    await expect(requireProjectAccess(u.eng, projectA, "manage")).rejects.toMatchObject({ status: 403 });
  });
  it("engineer not assigned: no access (404)", async () => {
    expect(await getProjectAccess(u.outsider, projectA)).toBeNull();
    await expect(requireProjectAccess(u.outsider, projectA)).rejects.toMatchObject({ status: 404 });
  });
  it("client: view only, not team; viewer cannot message", async () => {
    expect(await getProjectAccess(u.client, projectA)).toMatchObject({ isTeam: false, canEdit: false, canManage: false, canMessage: true });
    expect(await getProjectAccess(u.viewer, projectA)).toMatchObject({ isTeam: false, canMessage: false });
  });
  it("client cannot see another client's project", async () => {
    expect(await getProjectAccess(u.client, projectB)).toBeNull();
    await expect(requireProjectAccess(u.other, projectA)).rejects.toMatchObject({ status: 404 });
    const visible = await db.project.findMany({ where: { AND: [visibleProjectsWhere(u.client), { id: { in: [projectA, projectB] } }] } });
    expect(visible.map((p) => p.id)).toEqual([projectA]);
  });
});

describe("client filtering of project content (server-side where clauses)", () => {
  it("messages: internal hidden from clients, visible to team", async () => {
    const client = (await getProjectAccess(u.client, projectA))!;
    const team = (await getProjectAccess(u.eng, projectA))!;
    expect((await db.message.findMany({ where: messagesWhere(client) })).map((m) => m.body)).toEqual(["public"]);
    expect((await db.message.findMany({ where: messagesWhere(team) })).map((m) => m.body).sort()).toEqual(["public", "secret"]);
  });
  it("updates, requirements, test plans and checks", async () => {
    const c = (await getProjectAccess(u.client, projectA))!;
    expect((await db.projectUpdate.findMany({ where: updatesWhere(c) })).map((x) => x.title)).toEqual(["pub"]);
    expect((await db.requirement.findMany({ where: requirementsWhere(c) })).map((x) => x.code)).toEqual(["REQ-002"]);
    expect((await db.testPlan.findMany({ where: testPlansWhere(c) })).map((x) => x.title)).toEqual(["visible"]);
    expect((await db.validationCheck.findMany({ where: checksWhere(c) })).map((x) => x.name)).toEqual(["visible"]);
  });
  it("deliverables and reports: clients see released only", async () => {
    const c = (await getProjectAccess(u.client, projectA))!;
    const t = (await getProjectAccess(u.lead, projectA))!;
    expect((await db.deliverable.findMany({ where: deliverablesWhere(c) })).map((d) => d.title)).toEqual(["released"]);
    expect(await db.deliverable.count({ where: deliverablesWhere(t) })).toBe(2);
    expect((await db.report.findMany({ where: reportsWhere(c) })).map((r) => r.title)).toEqual(["released"]);
    expect(await db.report.count({ where: reportsWhere(t) })).toBe(3);
  });
  it("file downloads follow the same rules", async () => {
    const f = async (k: string) => (await db.storedFile.findUniqueOrThrow({ where: { id: fileIds[k] } }));
    expect(await canReadFile(u.client, await f("del-released"))).toBe(true);
    expect(await canReadFile(u.client, await f("del-unreleased"))).toBe(false);
    expect(await canReadFile(u.client, await f("rep-approved"))).toBe(false);
    expect(await canReadFile(u.client, await f("rep-released"))).toBe(true);
    expect(await canReadFile(u.other, await f("rep-released"))).toBe(false);
    expect(await canReadFile(u.eng, await f("del-unreleased"))).toBe(true);
    expect(await canReadFile(u.outsider, await f("del-released"))).toBe(false);
  });
});

describe("enquiry access", () => {
  it("clients see only their own enquiries; others get 404", async () => {
    await expect(enquiryForUser(u.client, enquiryA)).resolves.toMatchObject({ staff: false });
    await expect(enquiryForUser(u.other, enquiryA)).rejects.toMatchObject({ status: 404 });
  });
  it("engineers see assigned enquiries only", async () => {
    await expect(enquiryForUser(u.eng, enquiryA)).resolves.toMatchObject({ staff: true });
    await expect(enquiryForUser(u.outsider, enquiryA)).rejects.toMatchObject({ status: 404 });
    const listed = await db.enquiry.findMany({ where: { AND: [enquiriesWhere(u.outsider), { id: enquiryA }] } });
    expect(listed).toHaveLength(0);
  });
  it("admin sees everything", async () => {
    await expect(enquiryForUser(u.admin, enquiryA)).resolves.toMatchObject({ staff: true });
  });
});
