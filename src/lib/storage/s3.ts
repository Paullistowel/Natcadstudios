/**
 * S3-compatible storage driver (AWS S3, MinIO, Cloudflare R2, Wasabi, moto, ...). Selected with STORAGE_DRIVER=s3.
 * The engine's natcad_engine/storage_s3.py reads the same variables and writes the same object keys.
 *
 * Environment:
 *   S3_BUCKET, S3_REGION (required)
 *   S3_ENDPOINT (optional; MinIO / R2 / moto URL)          S3_FORCE_PATH_STYLE (true for MinIO / moto)
 *   S3_ACCESS_KEY_ID + S3_SECRET_ACCESS_KEY (both, or neither to use the default AWS credential chain)
 *   S3_PREFIX (optional, e.g. "natcad/")                    S3_SSE = AES256 (default) | aws:kms | none, S3_SSE_KMS_KEY_ID
 *   S3_MAX_ATTEMPTS (5), S3_CONNECT_TIMEOUT_MS (5000), S3_REQUEST_TIMEOUT_MS (60000, socket idle timeout)
 *
 * Objects are written without an ACL (the bucket stays private) and are only ever served through the
 * app's authorised routes. No "server-only" import here so scripts/migrate-storage.ts can use it; the app
 * reaches it only through driver.ts, which is server-only.
 */
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  type PutObjectCommandInput,
  type HeadObjectCommandOutput,
} from "@aws-sdk/client-s3";
import { createHash } from "crypto";
import { assertValidKey, contentTypeForKey } from "./keys";

export class StorageConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageConfigError";
  }
}

/** Raised for a missing object; `code` matches the local driver's ENOENT. */
export class StorageNotFoundError extends Error {
  code = "ENOENT";
  constructor(key: string) {
    super(`Storage object not found: ${key}`);
    this.name = "StorageNotFoundError";
  }
}

export type S3Config = {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle: boolean;
  prefix: string;
  sse: "AES256" | "aws:kms" | "none";
  sseKmsKeyId?: string;
  maxAttempts: number;
  connectTimeoutMs: number;
  requestTimeoutMs: number;
};

type Env = Record<string, string | undefined>;

const val = (env: Env, name: string) => {
  const v = env[name]?.trim();
  return v ? v : undefined;
};

function num(env: Env, name: string, dflt: number): number {
  const v = val(env, name);
  if (v === undefined) return dflt;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new StorageConfigError(`${name} must be a positive number (got "${v}")`);
  return n;
}

/** Validate the S3 environment. Throws StorageConfigError naming every missing variable. */
export function loadS3Config(env: Env = process.env): S3Config {
  const missing = ["S3_BUCKET", "S3_REGION"].filter((n) => !val(env, n));
  const keyId = val(env, "S3_ACCESS_KEY_ID");
  const secret = val(env, "S3_SECRET_ACCESS_KEY");
  if (Boolean(keyId) !== Boolean(secret)) missing.push(keyId ? "S3_SECRET_ACCESS_KEY" : "S3_ACCESS_KEY_ID");
  if (missing.length) {
    throw new StorageConfigError(
      `STORAGE_DRIVER=s3 but the S3 storage driver is misconfigured: missing ${missing.join(", ")}. See docs/DEPLOYMENT.md (S3 storage).`,
    );
  }
  const sse = val(env, "S3_SSE") ?? "AES256";
  if (sse !== "AES256" && sse !== "aws:kms" && sse !== "none") {
    throw new StorageConfigError(`S3_SSE must be one of AES256, aws:kms, none (got "${sse}")`);
  }
  let prefix = val(env, "S3_PREFIX") ?? "";
  if (prefix && !prefix.endsWith("/")) prefix += "/";
  if (prefix.startsWith("/") || prefix.split("/").includes("..")) throw new StorageConfigError(`S3_PREFIX is invalid: "${prefix}"`);
  const endpoint = val(env, "S3_ENDPOINT");
  if (endpoint && !/^https?:\/\//.test(endpoint)) throw new StorageConfigError(`S3_ENDPOINT must be an http(s) URL (got "${endpoint}")`);
  return {
    bucket: val(env, "S3_BUCKET")!,
    region: val(env, "S3_REGION")!,
    endpoint,
    accessKeyId: keyId,
    secretAccessKey: secret,
    forcePathStyle: ["1", "true", "yes", "on"].includes((val(env, "S3_FORCE_PATH_STYLE") ?? "").toLowerCase()),
    prefix,
    sse,
    sseKmsKeyId: val(env, "S3_SSE_KMS_KEY_ID"),
    maxAttempts: Math.round(num(env, "S3_MAX_ATTEMPTS", 5)),
    connectTimeoutMs: num(env, "S3_CONNECT_TIMEOUT_MS", 5_000),
    requestTimeoutMs: num(env, "S3_REQUEST_TIMEOUT_MS", 60_000),
  };
}

function isMissing(err: unknown): boolean {
  const e = err as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return e?.name === "NoSuchKey" || e?.name === "NotFound" || e?.Code === "NoSuchKey" || e?.$metadata?.httpStatusCode === 404;
}

export type S3Driver = ReturnType<typeof createS3Driver>;

export function createS3Driver(cfg: S3Config) {
  const client = new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint,
    forcePathStyle: cfg.forcePathStyle,
    credentials: cfg.accessKeyId && cfg.secretAccessKey ? { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } : undefined,
    maxAttempts: cfg.maxAttempts,
    retryMode: "standard",
    requestHandler: { connectionTimeout: cfg.connectTimeoutMs, requestTimeout: cfg.requestTimeoutMs },
    // Third-party S3 implementations do not all support the SDK's newer default CRC checksums.
    ...(cfg.endpoint ? { requestChecksumCalculation: "WHEN_REQUIRED" as const, responseChecksumValidation: "WHEN_REQUIRED" as const } : {}),
  });
  const objectKey = (key: string) => cfg.prefix + assertValidKey(key);
  const Bucket = cfg.bucket;

  async function getBody(key: string, abortSignal?: AbortSignal) {
    const Key = objectKey(key);
    try {
      const out = await client.send(new GetObjectCommand({ Bucket, Key }), { abortSignal });
      if (!out.Body) throw new StorageNotFoundError(key);
      return out.Body;
    } catch (err) {
      if (isMissing(err)) throw new StorageNotFoundError(key);
      throw err;
    }
  }

  return {
    config: cfg,
    client,

    async put(key: string, data: Buffer, opts?: { contentType?: string }): Promise<void> {
      const input: PutObjectCommandInput = {
        Bucket,
        Key: objectKey(key),
        Body: data,
        ContentLength: data.length,
        ContentType: opts?.contentType ?? contentTypeForKey(key),
        ContentMD5: createHash("md5").update(data).digest("base64"), // server-side integrity check
        Metadata: { sha256: createHash("sha256").update(data).digest("hex") },
      };
      if (cfg.sse !== "none") {
        input.ServerSideEncryption = cfg.sse;
        if (cfg.sse === "aws:kms" && cfg.sseKmsKeyId) input.SSEKMSKeyId = cfg.sseKmsKeyId;
      }
      await client.send(new PutObjectCommand(input));
    },

    async get(key: string): Promise<Buffer> {
      const body = await getBody(key);
      return Buffer.from(await body.transformToByteArray());
    },

    /**
     * Lazily-started web ReadableStream: the GetObject request is made on the first pull, and chunks are
     * pulled from the socket only as fast as the consumer reads (backpressure). Cancel aborts the request.
     * A missing object or misconfiguration surfaces as a stream error (as with the local driver's ENOENT).
     */
    stream(key: string): ReadableStream<Uint8Array> {
      objectKey(key); // validate synchronously
      const abort = new AbortController();
      let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
      return new ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            if (!reader) reader = (await getBody(key, abort.signal)).transformToWebStream().getReader() as ReadableStreamDefaultReader<Uint8Array>;
            const { done, value } = await reader.read();
            if (done) controller.close();
            else controller.enqueue(value);
          } catch (err) {
            controller.error(err);
          }
        },
        async cancel(reason) {
          abort.abort(reason);
          await reader?.cancel(reason).catch(() => {});
        },
      });
    },

    async remove(key: string): Promise<void> {
      await client.send(new DeleteObjectCommand({ Bucket, Key: objectKey(key) }));
    },

    /** Object metadata, or null when it does not exist. */
    async head(key: string): Promise<HeadObjectCommandOutput | null> {
      try {
        return await client.send(new HeadObjectCommand({ Bucket, Key: objectKey(key) }));
      } catch (err) {
        if (isMissing(err)) return null;
        throw err;
      }
    },

    async exists(key: string): Promise<boolean> {
      return (await this.head(key)) !== null;
    },
  };
}
