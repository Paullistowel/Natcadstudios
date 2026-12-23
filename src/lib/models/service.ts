import "server-only";
import type { Model } from "@prisma/client";
import { db } from "../db";
import { HttpError } from "../http";
import { randomCode, slugify } from "../ids";
import { saveUpload } from "../storage/files";
import { cadFormatOf, checkUpload } from "../storage/policy";
import type { ModelMetaInput } from "./schema";

/** Unique, URL-safe slug for a model name. */
export async function uniqueModelSlug(name: string): Promise<string> {
  const base = slugify(name) || "model";
  for (let i = 0; i < 6; i++) {
    const slug = i === 0 ? base : `${base}-${randomCode(4).toLowerCase()}`;
    const exists = await db.model.findUnique({ where: { slug }, select: { id: true } });
    if (!exists) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Validate an uploaded CAD source before anything is persisted. */
export function checkSourceFile(file: unknown): File {
  if (!(file instanceof File)) throw new HttpError(400, "Attach a CAD file (field `file`).");
  const problem = checkUpload("MODEL_SOURCE", file.name, file.size);
  if (problem) throw new HttpError(400, `${file.name}: ${problem}`);
  if (!cadFormatOf(file.name)) throw new HttpError(400, "Unsupported CAD format.");
  return file;
}

/** Store the source file and create an UPLOADED revision for the engine worker to pick up. */
export async function createRevision(args: {
  model: Pick<Model, "id" | "projectId">;
  file: File;
  userId: string;
  label: string | null;
  changeNote: string | null;
}) {
  const format = cadFormatOf(args.file.name)!;
  const stored = await saveUpload(args.file, {
    purpose: "MODEL_SOURCE",
    kind: "MODEL_SOURCE",
    uploadedById: args.userId,
    projectId: args.model.projectId,
    visibility: "PRIVATE",
  });
  // Auto-increment within the model; retry on the (modelId, revision) unique constraint race.
  for (let attempt = 0; attempt < 3; attempt++) {
    const last = await db.modelRevision.findFirst({ where: { modelId: args.model.id }, orderBy: { revision: "desc" }, select: { revision: true } });
    try {
      return await db.modelRevision.create({
        data: {
          modelId: args.model.id,
          revision: (last?.revision ?? 0) + 1,
          label: args.label,
          changeNote: args.changeNote,
          sourceFileId: stored.id,
          sourceFormat: format,
          status: "UPLOADED",
          units: "mm",
          createdById: args.userId,
        },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002" || attempt === 2) throw e;
    }
  }
  throw new HttpError(409, "Could not allocate a revision number");
}

export async function createModelWithRevision(args: {
  meta: ModelMetaInput;
  projectId: string | null;
  file: File;
  userId: string;
  label: string | null;
  changeNote: string | null;
}) {
  const slug = await uniqueModelSlug(args.meta.name);
  const model = await db.model.create({
    data: {
      slug,
      name: args.meta.name,
      description: args.meta.description,
      projectId: args.projectId,
      industry: args.meta.industry,
      discipline: args.meta.discipline,
      componentType: args.meta.componentType,
      ownership: args.meta.ownership,
      licence: args.meta.licence,
      attribution: args.meta.attribution,
      sourceUrl: args.meta.sourceUrl,
      visibility: args.meta.visibility,
      tags: args.meta.tags,
      createdById: args.userId,
    },
  });
  try {
    const revision = await createRevision({ model, file: args.file, userId: args.userId, label: args.label, changeNote: args.changeNote });
    return { model, revision };
  } catch (e) {
    await db.model.delete({ where: { id: model.id } }).catch(() => undefined);
    throw e;
  }
}
