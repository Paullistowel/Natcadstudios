import { db } from "./db";
import type { Prisma } from "@prisma/client";

export async function audit(params: {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ip?: string | null;
}) {
  try {
    await db.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        metadata: params.metadata,
        ip: params.ip ?? null,
      },
    });
  } catch (err) {
    // Auditing must never break the user-facing operation, but failures must be visible in logs.
    console.error("[audit] failed to write audit log", params.action, err);
  }
}
