/**
 * Storage drivers against a real S3-compatible server: moto (engine/.venv/bin/moto_server) is started on a
 * free port for the duration of this file. Skipped when moto is not installed
 * (engine/.venv/bin/pip install -r engine/requirements-dev.txt). Set S3_TEST_ENDPOINT to use a running server instead.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "child_process";
import { existsSync, promises as fs } from "fs";
import { createHash, randomBytes } from "crypto";
import net from "net";
import path from "path";
import { CreateBucketCommand, GetObjectAclCommand, S3Client } from "@aws-sdk/client-s3";
import { storage, localDriver, storageRoot } from "@/lib/storage/driver";
import { StorageNotFoundError } from "@/lib/storage/s3";

const MOTO = path.resolve(__dirname, "../../engine/.venv/bin/moto_server");
const external = process.env.S3_TEST_ENDPOINT;
const available = Boolean(external) || existsSync(MOTO);

const S3_VARS = ["S3_BUCKET", "S3_REGION", "S3_ENDPOINT", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "S3_FORCE_PATH_STYLE", "S3_PREFIX", "S3_SSE"];
const saved: Record<string, string | undefined> = {};
for (const k of ["STORAGE_DRIVER", ...S3_VARS]) saved[k] = process.env[k];

function restoreEnv() {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const port = (srv.address() as net.AddressInfo).port;
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

async function waitFor(url: string, ms = 20_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  throw new Error(`moto did not start at ${url}`);
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<{ bytes: number; sha: string; chunks: number }> {
  const h = createHash("sha256");
  let bytes = 0;
  let chunks = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    h.update(value);
    bytes += value.length;
    chunks++;
  }
  return { bytes, sha: h.digest("hex"), chunks };
}

const BAD_KEYS = ["../escape.txt", "general/../../escape.txt", "/etc/passwd", "general\\x\\y.txt", "general//x.txt", "general/./x.txt", ""];

describe("storage key validation (local driver)", () => {
  it("rejects path traversal and malformed keys", async () => {
    for (const key of BAD_KEYS) {
      await expect(localDriver.put(key, Buffer.from("x")), key).rejects.toThrow(/Invalid storage key/);
      await expect(localDriver.get(key), key).rejects.toThrow(/Invalid storage key/);
      expect(() => localDriver.stream(key), key).toThrow(/Invalid storage key/);
      await expect(localDriver.remove(key), key).rejects.toThrow(/Invalid storage key/);
    }
    expect(existsSync(path.resolve(storageRoot(), "..", "escape.txt"))).toBe(false);
  });

  it("still round-trips valid keys", async () => {
    const key = `general/test/${randomBytes(12).toString("hex")}/hello.txt`;
    await localDriver.put(key, Buffer.from("hello"));
    expect((await localDriver.get(key)).toString()).toBe("hello");
    expect((await readAll(localDriver.stream(key) as ReadableStream<Uint8Array>)).bytes).toBe(5);
    await localDriver.remove(key);
    await localDriver.remove(key); // idempotent
    await fs.rm(path.resolve(storageRoot(), "general/test"), { recursive: true, force: true });
    await fs.rmdir(path.resolve(storageRoot(), "general")).catch(() => {}); // only if now empty
  });
});

describe("storage() driver selection", () => {
  afterAll(restoreEnv);

  it("fails fast naming the missing S3 variables", () => {
    process.env.STORAGE_DRIVER = "s3";
    for (const k of S3_VARS) delete process.env[k];
    expect(() => storage()).toThrow(/missing S3_BUCKET, S3_REGION/);
    process.env.S3_BUCKET = "b";
    process.env.S3_REGION = "us-east-1";
    process.env.S3_ACCESS_KEY_ID = "only-the-id";
    expect(() => storage()).toThrow(/missing S3_SECRET_ACCESS_KEY/);
    delete process.env.S3_ACCESS_KEY_ID;
    process.env.S3_SSE = "rot13";
    expect(() => storage()).toThrow(/S3_SSE must be one of/);
  });

  it("rejects unknown drivers and defaults to local", () => {
    process.env.STORAGE_DRIVER = "ftp";
    expect(() => storage()).toThrow(/not supported/);
    delete process.env.STORAGE_DRIVER;
    expect(storage()).toBe(localDriver);
  });
});

describe.skipIf(!available)("S3 driver against moto", () => {
  let moto: ChildProcess | null = null;
  let endpoint = external ?? "";
  const bucket = `natcad-test-${randomBytes(4).toString("hex")}`;

  beforeAll(async () => {
    if (!external) {
      const port = await freePort();
      endpoint = `http://127.0.0.1:${port}`;
      moto = spawn(MOTO, ["-H", "127.0.0.1", "-p", String(port)], { stdio: "ignore" });
      await waitFor(endpoint);
    }
    Object.assign(process.env, {
      STORAGE_DRIVER: "s3",
      S3_BUCKET: bucket,
      S3_REGION: "us-east-1",
      S3_ENDPOINT: endpoint,
      S3_ACCESS_KEY_ID: "test",
      S3_SECRET_ACCESS_KEY: "test",
      S3_FORCE_PATH_STYLE: "true",
      S3_PREFIX: "natcad",
    });
    delete process.env.S3_SSE;
    const admin = new S3Client({ region: "us-east-1", endpoint, forcePathStyle: true, credentials: { accessKeyId: "test", secretAccessKey: "test" } });
    await admin.send(new CreateBucketCommand({ Bucket: bucket }));
  }, 60_000);

  afterAll(() => {
    restoreEnv();
    moto?.kill("SIGTERM");
  });

  const key = (name: string) => `projects/cs3test/test/${randomBytes(12).toString("hex")}/${name}`;

  it("put / get / remove with content type, SSE, sha256 metadata and a private ACL", async () => {
    const k = key("part.step");
    const data = Buffer.from("ISO-10303-21;\nEND-ISO-10303-21;\n");
    await storage().put(k, data);
    expect((await storage().get(k)).equals(data)).toBe(true);

    const s3 = (storage() as unknown as { head: (k: string) => Promise<Record<string, unknown> | null>; client: S3Client });
    const head = await s3.head(k);
    expect(head?.ContentType).toBe("model/step");
    expect(head?.ServerSideEncryption).toBe("AES256");
    expect((head?.Metadata as Record<string, string>).sha256).toBe(createHash("sha256").update(data).digest("hex"));
    const acl = await s3.client.send(new GetObjectAclCommand({ Bucket: bucket, Key: `natcad/${k}` }));
    expect(acl.Grants?.every((g) => g.Grantee?.Type === "CanonicalUser")).toBe(true); // no AllUsers / AuthenticatedUsers

    await storage().put(k, Buffer.from("{}"), { contentType: "application/json" });
    expect((await s3.head(k))?.ContentType).toBe("application/json");

    await storage().remove(k);
    expect(await s3.head(k)).toBeNull();
    await storage().remove(k); // idempotent
  });

  it("streams a 20 MB object as a web ReadableStream", async () => {
    const k = key("big.msh");
    const data = randomBytes(20 * 1024 * 1024);
    await storage().put(k, data);
    const stream = storage().stream(k);
    expect(stream).toBeInstanceOf(ReadableStream);
    const out = await readAll(stream as ReadableStream<Uint8Array>);
    expect(out.bytes).toBe(data.length);
    expect(out.sha).toBe(createHash("sha256").update(data).digest("hex"));
    expect(out.chunks).toBeGreaterThan(1);
    // Works as an HTTP response body, as in GET /api/files/[id].
    const res = new Response(storage().stream(k));
    expect((await res.arrayBuffer()).byteLength).toBe(data.length);
    await storage().remove(k);
  }, 60_000);

  it("reports missing keys", async () => {
    const k = key("nope.glb");
    await expect(storage().get(k)).rejects.toBeInstanceOf(StorageNotFoundError);
    await expect(storage().get(k)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(readAll(storage().stream(k) as ReadableStream<Uint8Array>)).rejects.toBeInstanceOf(StorageNotFoundError);
  });

  it("rejects path traversal and malformed keys", async () => {
    for (const k of BAD_KEYS) {
      await expect(storage().put(k, Buffer.from("x")), k).rejects.toThrow(/Invalid storage key/);
      await expect(storage().get(k), k).rejects.toThrow(/Invalid storage key/);
      expect(() => storage().stream(k), k).toThrow(/Invalid storage key/);
      await expect(storage().remove(k), k).rejects.toThrow(/Invalid storage key/);
    }
  });
});
