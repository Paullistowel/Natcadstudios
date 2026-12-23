/**
 * One-off migration: copy every stored file from the local driver (STORAGE_DIR) to the S3 driver.
 *
 *   cd web && STORAGE_DIR=../storage S3_BUCKET=... S3_REGION=... [S3_ENDPOINT=...] \
 *     npx tsx scripts/migrate-storage.ts [--dry-run] [--limit N]
 *
 * - Reads S3 settings from the same variables as the app (STORAGE_DRIVER itself is ignored here).
 * - Every local file is hashed and compared with stored_files.sha256 and size before upload; mismatches
 *   are reported and NOT uploaded.
 * - Idempotent: an object that already exists with the same size and sha256 metadata is skipped, so the
 *   script can be re-run after an interruption. After an upload, the object is HEAD-checked.
 * - Exit code 1 if any file is missing locally or fails verification; switch STORAGE_DRIVER=s3 only
 *   after a clean run (and with uploads paused, or re-run once after pausing them).
 * - Local bytes are never deleted.
 */
import { PrismaClient } from "@prisma/client";
import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { assertValidKey } from "../src/lib/storage/keys";
import { createS3Driver, loadS3Config } from "../src/lib/storage/s3";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const limitArg = args.indexOf("--limit");
const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;

const root = path.resolve(process.cwd(), process.env.STORAGE_DIR || "../storage");
const db = new PrismaClient();

async function main() {
  const cfg = loadS3Config();
  const s3 = createS3Driver(cfg);
  console.log(`${dryRun ? "[dry run] " : ""}Copying ${root} → s3://${cfg.bucket}/${cfg.prefix}${cfg.endpoint ? ` (${cfg.endpoint})` : ""}`);

  const counts = { copied: 0, skipped: 0, missing: 0, mismatch: 0, invalid: 0, failed: 0 };
  let bytes = 0;
  let cursor: string | undefined;
  let seen = 0;
  for (;;) {
    const batch = await db.storedFile.findMany({
      orderBy: { id: "asc" },
      take: 200,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, key: true, size: true, sha256: true },
    });
    if (!batch.length) break;
    cursor = batch[batch.length - 1].id;
    for (const f of batch) {
      if (seen++ >= limit) break;
      try {
        assertValidKey(f.key);
      } catch {
        counts.invalid++;
        console.error(`INVALID KEY  ${f.id} ${JSON.stringify(f.key)}`);
        continue;
      }
      try {
        const head = await s3.head(f.key);
        if (head && head.ContentLength === f.size && head.Metadata?.sha256 === f.sha256) {
          counts.skipped++;
          continue;
        }
        let data: Buffer;
        try {
          data = await fs.readFile(path.join(root, f.key));
        } catch {
          counts.missing++;
          console.error(`MISSING      ${f.id} ${f.key}`);
          continue;
        }
        const digest = createHash("sha256").update(data).digest("hex");
        if (digest !== f.sha256 || data.length !== f.size) {
          counts.mismatch++;
          console.error(`SHA MISMATCH ${f.id} ${f.key} (db ${f.sha256.slice(0, 12)}…/${f.size} B, disk ${digest.slice(0, 12)}…/${data.length} B)`);
          continue;
        }
        if (dryRun) {
          console.log(`would copy   ${f.key} (${data.length} B)`);
        } else {
          await s3.put(f.key, data);
          const after = await s3.head(f.key);
          if (!after || after.ContentLength !== f.size || after.Metadata?.sha256 !== f.sha256) throw new Error("post-upload verification failed");
          console.log(`copied       ${f.key} (${data.length} B)`);
        }
        counts.copied++;
        bytes += data.length;
      } catch (err) {
        counts.failed++;
        console.error(`FAILED       ${f.id} ${f.key}: ${(err as Error).message}`);
      }
    }
    if (seen >= limit) break;
  }
  console.log(
    `${dryRun ? "[dry run] would copy" : "copied"} ${counts.copied} (${(bytes / 1048576).toFixed(1)} MB), already present ${counts.skipped}, ` +
      `missing locally ${counts.missing}, sha256 mismatch ${counts.mismatch}, invalid keys ${counts.invalid}, failed ${counts.failed}`,
  );
  return counts.missing + counts.mismatch + counts.invalid + counts.failed === 0;
}

main()
  .catch((err) => {
    console.error((err as Error).message);
    return false;
  })
  .then(async (ok) => {
    await db.$disconnect();
    process.exit(ok ? 0 : 1);
  });
