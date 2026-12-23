import "server-only";
import { promises as fs, createReadStream } from "fs";
import path from "path";
import { Readable } from "stream";
import { assertValidKey } from "./keys";
import { createS3Driver, loadS3Config, type S3Config, type S3Driver } from "./s3";

/**
 * Storage driver abstraction, selected by STORAGE_DRIVER:
 * - `local` (default): bytes under STORAGE_DIR (outside /public, never web-served directly).
 * - `s3`: a private S3-compatible bucket (see ./s3.ts and docs/DEPLOYMENT.md for the environment).
 * The Python engine worker uses the same driver switch, key scheme and (for s3) bucket and prefix.
 */
export interface StorageDriver {
  /** `opts.contentType` defaults to one derived from the key's extension (used by the s3 driver). */
  put(key: string, data: Buffer, opts?: { contentType?: string }): Promise<void>;
  get(key: string): Promise<Buffer>;
  /** A web ReadableStream of the bytes. A missing object surfaces as a stream error. */
  stream(key: string): ReadableStream;
  /** Idempotent: removing a missing key is not an error. */
  remove(key: string): Promise<void>;
  /** Whether bytes exist for the key (lets callers fail cleanly before sending response headers). */
  exists(key: string): Promise<boolean>;
}

export function storageRoot(): string {
  const dir = process.env.STORAGE_DIR || "../storage";
  return path.resolve(process.cwd(), dir);
}

function safePath(key: string): string {
  assertValidKey(key);
  const root = storageRoot();
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export const localDriver: StorageDriver = {
  async put(key, data) {
    const full = safePath(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
  },
  async get(key) {
    return fs.readFile(safePath(key));
  },
  stream(key) {
    return Readable.toWeb(createReadStream(safePath(key))) as unknown as ReadableStream;
  },
  async remove(key) {
    await fs.rm(safePath(key), { force: true });
  },
  async exists(key) {
    return fs.stat(safePath(key)).then((st) => st.isFile(), () => false);
  },
};

// One S3 client per process, rebuilt only if the S3 environment changes (tests switch it).
let s3Cached: { sig: string; driver: S3Driver } | null = null;

function s3Driver(): S3Driver {
  const cfg: S3Config = loadS3Config(); // throws StorageConfigError naming missing variables
  const sig = JSON.stringify(cfg);
  if (!s3Cached || s3Cached.sig !== sig) s3Cached = { sig, driver: createS3Driver(cfg) };
  return s3Cached.driver;
}

/** Human-readable location of stored bytes (admin System page). */
export function storageLocation(): string {
  if ((process.env.STORAGE_DRIVER || "local") !== "s3") return storageRoot();
  try {
    const c = loadS3Config();
    return `s3://${c.bucket}/${c.prefix}${c.endpoint ? ` (${c.endpoint})` : ""}`;
  } catch (err) {
    return (err as Error).message;
  }
}

export function storage(): StorageDriver {
  const driver = process.env.STORAGE_DRIVER || "local";
  if (driver === "local") return localDriver;
  if (driver === "s3") return s3Driver();
  throw new Error(`Storage driver "${driver}" is not supported (use STORAGE_DRIVER=local or s3). See docs/DEPLOYMENT.md.`);
}
