import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { hashToken, type SessionUser } from "@/lib/auth/session";
import { changePassword, describeUserAgent, listSessions, passwordSchema, profileSchema, revokeOtherSessions, revokeSession, updateProfile } from "@/lib/workspace/account";
import { searchWorkspace } from "@/lib/workspace/search";

const tag = randomBytes(4).toString("hex");
const OLD = "old-password-123";
const u: Record<string, SessionUser> = {};
const tokens = { mine: hashToken(`mine-${tag}`), phone: hashToken(`phone-${tag}`), other: hashToken(`other-${tag}`) };
const soon = () => new Date(Date.now() + 86400_000);
const projectIds: string[] = [];

async function mk(key: string, role: "ADMIN" | "ENGINEER" | "CLIENT") {
  const r = await db.user.create({ data: { email: `${key}-${tag}@test.local`, name: key, role, passwordHash: await hashPassword(OLD) } });
  u[key] = { id: r.id, email: r.email, name: r.name, role: r.role, organisation: null };
}

beforeAll(async () => {
  await mk("alice", "CLIENT");
  await mk("bob", "CLIENT");
  await mk("eng", "ENGINEER");
  await mk("admin", "ADMIN");
  await db.session.createMany({
    data: [
      { tokenHash: tokens.mine, userId: u.alice.id, expiresAt: soon(), userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140.0 Safari/537.36" },
      { tokenHash: tokens.phone, userId: u.alice.id, expiresAt: soon() },
      { tokenHash: hashToken(`expired-${tag}`), userId: u.alice.id, expiresAt: new Date(Date.now() - 1000) },
      { tokenHash: tokens.other, userId: u.bob.id, expiresAt: soon() },
    ],
  });
  for (const [k, member] of [["A", u.alice], ["B", u.bob]] as const) {
    const p = await db.project.create({ data: { code: `S-${tag}-${k}`, name: `Search ${tag} ${k}`, industry: "agriculture", discipline: "x", members: { create: { userId: member.id, role: "CLIENT" } } } });
    projectIds.push(p.id);
  }
  const brief = { contactName: `Contact ${tag}`, industry: "agriculture", discipline: "x", category: "x", problem: "p", description: "d", projectName: `Search ${tag}` };
  await db.enquiry.create({ data: { ...brief, reference: `E-${tag}-A`, email: u.alice.email, clientUserId: u.alice.id, status: "UNDER_REVIEW", assigneeId: u.admin.id, feasibilityNotes: `secret-${tag}` } });
  await db.enquiry.create({ data: { ...brief, reference: `E-${tag}-N`, email: "x@test.local", status: "NEW" } });
  const model = (slug: string, visibility: string, projectId: string | null) => db.model.create({ data: { name: `Search ${tag} ${slug}`, slug: `${slug}-${tag}`, visibility: visibility as never, projectId, ownership: "NATCAD_OWNED" } });
  await model("public", "PUBLIC", null);
  await model("library", "PRIVATE", null);
  await model("shared", "PROJECT", projectIds[0]);
  await model("internal", "PRIVATE", projectIds[0]);
});

afterAll(async () => {
  await db.model.deleteMany({ where: { slug: { endsWith: tag } } });
  await db.enquiry.deleteMany({ where: { reference: { startsWith: `E-${tag}` } } });
  await db.project.deleteMany({ where: { id: { in: projectIds } } });
  await db.auditLog.deleteMany({ where: { actorId: { in: Object.values(u).map((x) => x.id) } } });
  await db.user.deleteMany({ where: { email: { endsWith: `-${tag}@test.local` } } });
});

describe("profile", () => {
  it("validates input", () => {
    expect(profileSchema.partial().safeParse({ name: "  " }).success).toBe(false);
    expect(profileSchema.partial().safeParse({ phone: "call me" }).success).toBe(false);
    expect(profileSchema.partial().safeParse({ phone: "+44 (0)20 7946 0000", organisation: "" }).success).toBe(true);
    // Role, email and activation are not part of the schema, so they are stripped.
    expect(profileSchema.partial().parse({ name: "A", role: "ADMIN", email: "x@y.z" })).toEqual({ name: "A" });
  });

  it("changes only the caller and audits field names without the phone number", async () => {
    const r = await updateProfile(u.alice.id, { name: "Alice B", phone: "+44 20 7946 0000" });
    expect(r.changed).toEqual(["name", "phone"]);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.bob.id } })).name).toBe("bob");
    const log = await db.auditLog.findFirstOrThrow({ where: { actorId: u.alice.id, action: "account.profile_updated" } });
    expect(JSON.stringify(log.metadata)).not.toContain("7946");
    expect((await updateProfile(u.alice.id, { name: "Alice B" })).changed).toEqual([]);
  });
});

describe("sessions", () => {
  it("lists the user's own unexpired sessions, current first, without token hashes", async () => {
    const list = await listSessions(u.alice.id, tokens.mine);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ current: true, device: "Chrome on macOS" });
    expect(JSON.stringify(list)).not.toContain(tokens.mine);
  });

  it("cannot revoke another user's session or the current one", async () => {
    const bobs = await db.session.findFirstOrThrow({ where: { userId: u.bob.id } });
    await expect(revokeSession(u.alice.id, tokens.mine, bobs.id)).rejects.toMatchObject({ status: 404 });
    const mine = await db.session.findUniqueOrThrow({ where: { tokenHash: tokens.mine } });
    await expect(revokeSession(u.alice.id, tokens.mine, mine.id)).rejects.toMatchObject({ status: 409 });
    expect(await db.session.count({ where: { userId: u.bob.id } })).toBe(1);
  });

  it("revokes one, then all others", async () => {
    const phone = await db.session.findUniqueOrThrow({ where: { tokenHash: tokens.phone } });
    await revokeSession(u.alice.id, tokens.mine, phone.id);
    expect(await db.session.findUnique({ where: { id: phone.id } })).toBeNull();
    await db.session.create({ data: { tokenHash: tokens.phone, userId: u.alice.id, expiresAt: soon() } });
    await revokeOtherSessions(u.alice.id, tokens.mine);
    expect((await db.session.findMany({ where: { userId: u.alice.id } })).map((s) => s.tokenHash)).toEqual([tokens.mine]);
    expect(await db.session.count({ where: { userId: u.bob.id } })).toBe(1);
  });
});

describe("password", () => {
  const good = { currentPassword: OLD, newPassword: "new-password-456", confirmPassword: "new-password-456" };

  it("enforces length, confirmation and a different password", () => {
    expect(passwordSchema.safeParse(good).success).toBe(true);
    expect(passwordSchema.safeParse({ ...good, newPassword: "short", confirmPassword: "short" }).success).toBe(false);
    expect(passwordSchema.safeParse({ ...good, confirmPassword: "other-password-456" }).success).toBe(false);
    expect(passwordSchema.safeParse({ ...good, newPassword: OLD, confirmPassword: OLD }).success).toBe(false);
  });

  it("rejects a wrong current password and changes nothing", async () => {
    await expect(changePassword(u.alice.id, tokens.mine, { ...good, currentPassword: "wrong-password" })).rejects.toMatchObject({ status: 400 });
    const row = await db.user.findUniqueOrThrow({ where: { id: u.alice.id } });
    expect(await verifyPassword(OLD, row.passwordHash!)).toBe(true);
    expect(await db.auditLog.count({ where: { actorId: u.alice.id, action: "account.password_change_failed" } })).toBe(1);
  });

  it("changes it, keeps this session, revokes the others and voids unused links", async () => {
    await db.session.create({ data: { tokenHash: tokens.phone, userId: u.alice.id, expiresAt: soon() } });
    await db.inviteToken.create({ data: { tokenHash: hashToken(`reset-${tag}`), userId: u.alice.id, purpose: "RESET", expiresAt: soon() } });
    expect(await changePassword(u.alice.id, tokens.mine, good)).toEqual({ revoked: 1 });
    const row = await db.user.findUniqueOrThrow({ where: { id: u.alice.id } });
    expect(await verifyPassword(good.newPassword, row.passwordHash!)).toBe(true);
    expect((await db.session.findMany({ where: { userId: u.alice.id } })).map((s) => s.tokenHash)).toEqual([tokens.mine]);
    expect(await db.inviteToken.count({ where: { userId: u.alice.id } })).toBe(0);
  });

  it("limits attempts", async () => {
    const bad = { ...good, currentPassword: "wrong-password" };
    for (let i = 0; i < 5; i++) await expect(changePassword(u.bob.id, tokens.other, bad)).rejects.toMatchObject({ status: 400 });
    await expect(changePassword(u.bob.id, tokens.other, good)).rejects.toMatchObject({ status: 429 });
  });
});

describe("search", () => {
  const codes = async (key: string, q = `Search ${tag}`) => (await searchWorkspace(u[key], q)).map((h) => (h.type === "model" ? h.title.split(" ").pop()! : h.code)).sort();

  it("returns only what each user may open", async () => {
    expect(await codes("alice")).toEqual([`E-${tag}-A`, `S-${tag}-A`, "public", "shared"].sort());
    expect(await codes("bob")).toEqual([`S-${tag}-B`, "public"].sort());
    // Not on either project: the unassigned new enquiry, library and public models only.
    expect(await codes("eng")).toEqual([`E-${tag}-N`, "library", "public"].sort());
    expect(await codes("admin")).toHaveLength(8);
  });

  it("never searches internal fields, and ignores short queries", async () => {
    expect(await codes("alice", `secret-${tag}`)).toEqual([]);
    expect(await codes("alice", `Contact ${tag}`)).toEqual([]);
    expect(await codes("admin", "S")).toEqual([]);
  });
});

it("names devices from the user agent", () => {
  expect(describeUserAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0")).toBe("Edge on Windows");
  expect(describeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1")).toBe("Safari on iOS");
  expect(describeUserAgent("python-httpx/0.27")).toBe("API client (python-httpx)");
  expect(describeUserAgent(null)).toBe("Unknown device");
});
