/**
 * Publish the PUBLIC models of this machine's library to another deployment.
 *
 *   TARGET_DATABASE_URL=... S3_BUCKET=... S3_REGION=... S3_ENDPOINT=... S3_FORCE_PATH_STYLE=true S3_SSE=none \
 *     npx tsx scripts/publish-models.ts [--dry-run] [--skip-files] [--open-viewers]
 *
 * Reads from DATABASE_URL + STORAGE_DIR (never written to) and writes to TARGET_DATABASE_URL + the S3 bucket.
 * Copies: public models without a project, their READY revisions, client-visible studies that succeeded, the materials
 * those use, and the viewer / result files. Never copies: private or project models, original CAD files, meshes, user
 * accounts, enquiries or reports. File visibility is kept as it is, unless
 * --open-viewers is given: then every copied viewer file is public on the target, so visitors can open the model. Safe to re-run: rows are upserted by id.
 */
import { Prisma, PrismaClient } from "@prisma/client";
import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { createS3Driver, loadS3Config } from "../src/lib/storage/s3";

const dryRun = process.argv.includes("--dry-run");
const skipFiles = process.argv.includes("--skip-files");
const openViewers = process.argv.includes("--open-viewers");
const target = process.env.TARGET_DATABASE_URL;
if (!target) throw new Error("Set TARGET_DATABASE_URL to the database to publish to.");

const from = new PrismaClient();
const to = new PrismaClient({ datasourceUrl: target });
const root = path.resolve(process.cwd(), process.env.STORAGE_DIR || "../storage");

/** Prisma returns null for an empty Json column but only accepts DbNull when writing one. */
function row(r: object, jsonFields: string[] = []) {
  const out: Record<string, unknown> = { ...r } as Record<string, unknown>;
  for (const k of jsonFields) if (out[k] === null) out[k] = Prisma.DbNull;
  return out as never;
}

async function main() {
  const models = await from.model.findMany({ where: { visibility: "PUBLIC", projectId: null }, orderBy: { slug: "asc" } });
  const revisions = await from.modelRevision.findMany({ where: { modelId: { in: models.map((m) => m.id) }, status: "READY" } });
  const studies = await from.simulationStudy.findMany({
    where: { revisionId: { in: revisions.map((r) => r.id) }, projectId: null, clientVisible: true, jobs: { some: { status: "SUCCEEDED" } } },
  });
  const jobs = await from.simulationJob.findMany({ where: { studyId: { in: studies.map((s) => s.id) }, status: "SUCCEEDED" } });
  const results = await from.simulationResult.findMany({ where: { jobId: { in: jobs.map((j) => j.id) } } });
  const materials = await from.material.findMany({ where: { id: { in: studies.flatMap((s) => (s.materialId ? [s.materialId] : [])) } } });
  const fileIds = [...revisions.map((r) => r.viewerFileId), ...results.map((r) => r.fieldFileId)].filter((x): x is string => Boolean(x));
  const files = await from.storedFile.findMany({ where: { id: { in: fileIds } } });

  // Every file is verified before anything is written.
  const bytes = new Map<string, Buffer>();
  for (const f of files) {
    const data = await fs.readFile(path.join(root, f.key));
    if (data.length !== f.size || createHash("sha256").update(data).digest("hex") !== f.sha256) throw new Error(`File does not match its record: ${f.key}`);
    bytes.set(f.id, data);
  }
  const mb = (files.reduce((n, f) => n + f.size, 0) / 1048576).toFixed(1);
  console.log(`${models.length} models, ${revisions.length} revisions, ${studies.length} studies, ${results.length} results, ${materials.length} materials, ${files.length} files (${mb} MB)`);
  const hidden = files.filter((f) => f.visibility !== "PUBLIC");
  if (hidden.length) console.log(`${hidden.length} files are marked private here and ${openViewers ? "become viewable on the target" : "stay private"}: ${hidden.map((f) => f.originalName).join(", ")}`);
  if (dryRun) return console.log("Dry run: nothing was written.");

  // Files first, so a model never appears before its geometry can be loaded.
  if (!skipFiles) {
    const s3 = createS3Driver(loadS3Config());
    let sent = 0;
    for (const f of files) {
      const ok = async () => { const h = await s3.head(f.key); return Boolean(h && h.ContentLength === f.size && h.Metadata?.sha256 === f.sha256); };
      if (await ok()) continue;
      await s3.put(f.key, bytes.get(f.id)!);
      if (!(await ok())) throw new Error(`Upload could not be verified: ${f.key}`);
      sent++;
    }
    console.log(`Uploaded ${sent} files, ${files.length - sent} already there.`);
  }

  const materialId = new Map<string, string>();
  await to.$transaction(async (tx) => {
    for (const m of materials) {
      const { id, ...data } = m;
      materialId.set(id, (await tx.material.upsert({ where: { name: m.name }, update: data, create: m })).id);
    }
    // Accounts are not copied, so references to local users are cleared.
    for (const f of files) { const d = { ...f, uploadedById: null, visibility: openViewers && f.kind === "MODEL_VIEWER" ? "PUBLIC" : f.visibility }; await tx.storedFile.upsert({ where: { id: f.id }, update: d, create: d }); }
    for (const m of models) { const d = { ...m, createdById: null }; await tx.model.upsert({ where: { id: m.id }, update: d, create: d }); }
    for (const r of revisions) {
      const d = row({ ...r, createdById: null, lockedBy: null, lockedAt: null, processingLog: null }, ["bbox", "partTree", "integrity"]);
      await tx.modelRevision.upsert({ where: { id: r.id }, update: d, create: d });
    }
    for (const s of studies) {
      const d = row({ ...s, createdById: null, materialId: s.materialId ? materialId.get(s.materialId) : null });
      await tx.simulationStudy.upsert({ where: { id: s.id }, update: d, create: d });
    }
    for (const j of jobs) {
      const d = row({ ...j, submittedById: null, workerId: null, lockedAt: null, log: "" });
      await tx.simulationJob.upsert({ where: { id: j.id }, update: d, create: d });
    }
    for (const r of results) {
      const d = row({ ...r, meshFileId: null }, ["reactionForceN", "appliedForceN", "meshQuality", "criteriaEvaluation"]);
      await tx.simulationResult.upsert({ where: { id: r.id }, update: d, create: d });
    }
  }, { timeout: 120_000, maxWait: 20_000 });
  console.log("Published. Run prisma/seed-content.ts against the target to link portfolio projects to their models.");
}

main()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => Promise.all([from.$disconnect(), to.$disconnect()]));
