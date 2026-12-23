import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { StoredFile } from "@prisma/client";
import { db } from "../db";
import { storage } from "./driver";
import { checkUpload, extensionOf, type UploadPurpose } from "./policy";
import { HttpError } from "../http";
import { getProjectAccess, canViewEnquiry, canViewModel } from "../auth/permissions";
import type { SessionUser } from "../auth/session";

const MIME: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  txt: "text/plain", csv: "text/csv", glb: "model/gltf-binary", gltf: "model/gltf+json",
  stl: "model/stl", obj: "model/obj", step: "model/step", stp: "model/step", iges: "model/iges", igs: "model/iges",
  zip: "application/zip", json: "application/json", mp4: "video/mp4",
};

function sanitiseName(name: string) {
  return name.replace(/[^\w.\-]+/g, "_").slice(-120) || "file";
}

/** Persist an uploaded File after enforcing the upload policy for its purpose. */
export async function saveUpload(
  file: File,
  opts: { purpose: UploadPurpose; kind: string; uploadedById?: string | null; projectId?: string | null; visibility?: "PRIVATE" | "PUBLIC" },
): Promise<StoredFile> {
  const problem = checkUpload(opts.purpose, file.name, file.size);
  if (problem) throw new HttpError(400, `${file.name}: ${problem}`);
  const data = Buffer.from(await file.arrayBuffer());
  return saveBuffer(data, file.name, opts);
}

export async function saveBuffer(
  data: Buffer,
  originalName: string,
  opts: { kind: string; uploadedById?: string | null; projectId?: string | null; visibility?: "PRIVATE" | "PUBLIC"; mimeType?: string },
): Promise<StoredFile> {
  const ext = extensionOf(originalName);
  const scope = opts.projectId ? `projects/${opts.projectId}` : `general`;
  const key = `${scope}/${opts.kind.toLowerCase()}/${randomBytes(12).toString("hex")}/${sanitiseName(originalName)}`;
  await storage().put(key, data);
  return db.storedFile.create({
    data: {
      key,
      originalName: originalName.slice(0, 200),
      mimeType: opts.mimeType ?? MIME[ext] ?? "application/octet-stream",
      size: data.length,
      sha256: createHash("sha256").update(data).digest("hex"),
      kind: opts.kind,
      visibility: opts.visibility ?? "PRIVATE",
      uploadedById: opts.uploadedById ?? null,
      projectId: opts.projectId ?? null,
    },
  });
}

// ── Signed URLs ────────────────────────────────────────────────
// Short-lived capability links (e.g. for emailed report links). Normal in-app downloads use the session.

function sign(fileId: string, exp: number) {
  const secret = process.env.FILE_SIGNING_SECRET;
  if (!secret) throw new Error("FILE_SIGNING_SECRET is not set");
  return createHmac("sha256", secret).update(`${fileId}.${exp}`).digest("base64url");
}

export function signedFileUrl(fileId: string, ttlSeconds = 900) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return `/api/files/${fileId}?exp=${exp}&sig=${sign(fileId, exp)}`;
}

export function verifySignature(fileId: string, exp: string | null, sig: string | null) {
  if (!exp || !sig) return false;
  const e = Number(exp);
  if (!Number.isFinite(e) || e < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(fileId, e));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// ── Access resolution ──────────────────────────────────────────

/**
 * Decide whether `user` may read `file`. The rule is: a file is readable if it is referenced by
 * a record the user may see. Clients only see files attached to client-visible / released records.
 */
export async function canReadFile(user: SessionUser | null, file: StoredFile): Promise<boolean> {
  if (file.visibility === "PUBLIC") return true;
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (file.uploadedById === user.id) return true;

  if (file.kind === "ENQUIRY_REFERENCE") {
    const links = await db.enquiryFile.findMany({ where: { fileId: file.id }, include: { enquiry: true } });
    for (const l of links) {
      if (l.enquiry.clientUserId === user.id) return true;
      if (await canViewEnquiry(user, l.enquiry)) return true;
    }
    // Reference files carried into a project are visible to that project's team.
    if (file.projectId) {
      const a = await getProjectAccess(user, file.projectId);
      return Boolean(a?.isTeam);
    }
    return false;
  }

  // Library model files without a project.
  if (!file.projectId) {
    const rev = await db.modelRevision.findFirst({
      where: { OR: [{ sourceFileId: file.id }, { viewerFileId: file.id }] },
      include: { model: true },
    });
    if (rev) {
      // A public model's original source file is only public if the file itself is (owner IP stays view-only);
      // the viewer GLB follows the model's visibility. Staff can always read library sources.
      const isSource = rev.sourceFileId === file.id;
      if (isSource && rev.model.visibility === "PUBLIC" && user.role === "CLIENT") return false;
      return canViewModel(user, rev.model);
    }
    return user.role === "ENGINEER";
  }

  const access = await getProjectAccess(user, file.projectId);
  if (!access) return false;
  if (access.isTeam) return true;

  // Client: must be referenced by something released to them.
  const [deliverable, report, revision, result, record] = await Promise.all([
    db.deliverable.findFirst({ where: { fileId: file.id, released: true }, select: { id: true } }),
    db.report.findFirst({ where: { fileId: file.id, status: "RELEASED" }, select: { id: true } }),
    db.modelRevision.findFirst({
      where: { OR: [{ sourceFileId: file.id }, { viewerFileId: file.id }], model: { visibility: { in: ["PROJECT", "PUBLIC"] } } },
      select: { id: true },
    }),
    db.simulationResult.findFirst({
      where: { OR: [{ fieldFileId: file.id }, { meshFileId: file.id }], job: { study: { clientVisible: true } } },
      select: { id: true },
    }),
    db.testRecord.findFirst({ where: { evidenceFileId: file.id, testCase: { plan: { clientVisible: true } } }, select: { id: true } }),
  ]);
  return Boolean(deliverable || report || revision || result || record);
}
