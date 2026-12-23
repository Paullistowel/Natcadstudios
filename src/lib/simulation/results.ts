import "server-only";
import { db } from "../db";
import { HttpError } from "../http";
import { storage } from "../storage/driver";
import { requireJob } from "../models/access";
import type { SessionUser } from "../auth/session";

/** Load a SUCCEEDED job's result for a user who may see it. Anything else is a 404 (no fake results). */
export async function requireSucceededResult(user: SessionUser | null, jobId: string) {
  const { job, perms } = await requireJob(user, jobId);
  if (job.status !== "SUCCEEDED" || !job.result) throw new HttpError(404, "No solver result for this job");
  return { job, result: job.result, perms };
}

export async function readFieldFile(fieldFileId: string | null) {
  if (!fieldFileId) throw new HttpError(404, "This result has no field file");
  const file = await db.storedFile.findUnique({ where: { id: fieldFileId } });
  if (!file) throw new HttpError(404, "Result field file is missing");
  try {
    return { file, data: await storage().get(file.key) };
  } catch {
    throw new HttpError(410, "Result field content is unavailable");
  }
}

export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : String(v);
  // Neutralise spreadsheet formula injection and quote when needed.
  const safe = /^[=+\-@\t\r]/.test(s) && typeof v !== "number" ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const csvRow = (cells: unknown[]) => cells.map(csvCell).join(",");
