import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { HttpError } from "../http";
import { audit } from "../audit";
import type { SessionUser } from "../auth/session";
import type { ProjectAccess } from "../auth/permissions";
import { nextCode, resolveTestResult, type CheckStatus } from "./engineering";

// ── Requirements ────────────────────────────────────────────────

export type RequirementInput = {
  title: string;
  description?: string | null;
  category: string;
  priority: string;
  metric?: string | null;
  comparator?: string | null;
  threshold?: number | null;
  unit?: string | null;
  acceptanceCriteria?: string | null;
  status: string;
};

function quantitativeConsistent(r: { comparator?: string | null; threshold?: number | null }) {
  const hasC = Boolean(r.comparator);
  const hasT = r.threshold !== null && r.threshold !== undefined;
  if (hasC !== hasT) throw new HttpError(400, "A quantitative criterion needs both a comparator and a threshold.");
}

export async function createRequirement(user: SessionUser, access: ProjectAccess, input: RequirementInput) {
  if (!access.canEdit) throw new HttpError(403, "Insufficient permissions");
  quantitativeConsistent(input);
  for (let attempt = 0; attempt < 4; attempt++) {
    const codes = await db.requirement.findMany({ where: { projectId: access.projectId }, select: { code: true } });
    const code = nextCode("REQ", codes.map((c) => c.code));
    try {
      const r = await db.requirement.create({ data: { projectId: access.projectId, code, ...input } });
      await audit({ actorId: user.id, action: "requirement.created", entityType: "requirement", entityId: r.id, metadata: { projectId: access.projectId, code, revision: 1, values: { ...input } } });
      return r;
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  throw new HttpError(409, "Could not allocate a requirement code, try again.");
}

const TRACKED = ["title", "description", "category", "priority", "metric", "comparator", "threshold", "unit", "acceptanceCriteria", "status"] as const;

/** Edit bumps the revision and records the previous values in the audit log (the history view reads it). */
export async function updateRequirement(user: SessionUser, access: ProjectAccess, id: string, input: Partial<RequirementInput>) {
  if (!access.canEdit) throw new HttpError(403, "Insufficient permissions");
  const before = await db.requirement.findFirst({ where: { id, projectId: access.projectId } });
  if (!before) throw new HttpError(404, "Not found");
  const merged = { ...before, ...input };
  quantitativeConsistent(merged);
  const previous: Record<string, unknown> = {};
  const next: Record<string, unknown> = {};
  for (const k of TRACKED) {
    if (!(k in input)) continue;
    const a = before[k] ?? null;
    const b = (input as Record<string, unknown>)[k] ?? null;
    if (a !== b) {
      previous[k] = a;
      next[k] = b;
    }
  }
  if (Object.keys(next).length === 0) return { requirement: before, changed: false };
  const r = await db.requirement.update({ where: { id }, data: { ...input, revision: { increment: 1 } } });
  await audit({
    actorId: user.id,
    action: "requirement.revised",
    entityType: "requirement",
    entityId: id,
    metadata: { projectId: access.projectId, code: before.code, fromRevision: before.revision, revision: r.revision, previous, next } as Prisma.InputJsonValue,
  });
  return { requirement: r, changed: true };
}

// ── Test records → validation checks ────────────────────────────

export async function recordTest(
  user: SessionUser,
  access: ProjectAccess,
  caseId: string,
  input: {
    measuredValue: number | null;
    unit: string | null;
    conditions: string | null;
    notes: string | null;
    requestedResult: CheckStatus | null;
    overrideNote: string | null;
    performedAt: Date;
    performedById: string | null;
    evidenceFileId: string | null;
  },
) {
  if (!access.canEdit) throw new HttpError(403, "Insufficient permissions");
  const tc = await db.testCase.findFirst({ where: { id: caseId, plan: { projectId: access.projectId } }, include: { plan: true } });
  if (!tc) throw new HttpError(404, "Not found");
  const resolved = resolveTestResult({ testCase: tc, measured: input.measuredValue, requested: input.requestedResult, overrideNote: input.overrideNote });
  if (!resolved.ok) throw new HttpError(400, resolved.error);

  const performedById = input.performedById || user.id;
  if (performedById !== user.id) {
    const m = await db.projectMember.findFirst({ where: { projectId: access.projectId, userId: performedById, role: { in: ["LEAD", "ENGINEER"] } } });
    const admin = await db.user.findFirst({ where: { id: performedById, role: "ADMIN" } });
    if (!m && !admin) throw new HttpError(400, "'Performed by' must be a member of the engineering team.");
  }
  const notes = [input.notes, resolved.overridden ? `Result overridden from ${resolved.auto} to ${resolved.result}: ${input.overrideNote}` : null].filter(Boolean).join("\n\n") || null;
  const unit = input.unit ?? tc.unit;

  const { record, check } = await db.$transaction(async (tx) => {
    const record = await tx.testRecord.create({
      data: {
        caseId,
        measuredValue: input.measuredValue,
        unit,
        result: resolved.result,
        evidenceFileId: input.evidenceFileId,
        conditions: input.conditions,
        notes,
        performedById,
        performedAt: input.performedAt,
      },
    });
    const evidenceRef = { type: "TEST_RECORD", id: record.id, caseId: tc.id };
    const evidence = `Test record for ${tc.code} (${tc.title}) performed ${input.performedAt.toISOString().slice(0, 10)}${input.measuredValue !== null ? `; measured ${input.measuredValue} ${unit ?? ""}` : ""}${resolved.overridden ? "; result overridden by engineer" : ""}.`;
    const existing = await tx.validationCheck.findFirst({
      where: { projectId: access.projectId, source: "PHYSICAL_TEST", evidenceRef: { path: ["caseId"], equals: tc.id } },
    });
    const data = {
      name: `${tc.code} ${tc.title}`,
      requirementId: tc.requirementId,
      category: "TEST_ACCEPTANCE",
      source: "PHYSICAL_TEST",
      status: resolved.result,
      evidence,
      evidenceRef,
      measuredValue: input.measuredValue,
      threshold: tc.threshold,
      comparator: tc.comparator,
      unit,
      notes,
      evaluatedAt: new Date(),
    };
    const check = existing
      ? await tx.validationCheck.update({ where: { id: existing.id }, data })
      : await tx.validationCheck.create({ data: { ...data, projectId: access.projectId, clientVisible: tc.plan.clientVisible } });
    return { record, check };
  });
  await audit({
    actorId: user.id,
    action: "test_record.created",
    entityType: "test_record",
    entityId: record.id,
    metadata: { projectId: access.projectId, caseId, result: resolved.result, auto: resolved.auto, overridden: resolved.overridden, checkId: check.id },
  });
  return { record, check, resolved };
}
