/**
 * Storage key rules shared by every driver (and by scripts/migrate-storage.ts, so no "server-only").
 * Key scheme (docs/CONTRACTS.md §2): {projects/<projectId> | general}/<kind>/<24 hex>/<sanitised filename>.
 */

const SEGMENT = /^[\w.\-]+$/;

/** Throws unless `key` is a plain relative key: no traversal, absolute paths, backslashes or empty segments. */
export function assertValidKey(key: string): string {
  if (typeof key !== "string" || !key || key.length > 1024 || key.startsWith("/") || key.includes("\\") || key.includes("\0")) {
    throw new Error("Invalid storage key");
  }
  for (const seg of key.split("/")) {
    if (seg === "" || seg === "." || seg === ".." || !SEGMENT.test(seg)) throw new Error("Invalid storage key");
  }
  return key;
}

const MIME: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  txt: "text/plain", csv: "text/csv", glb: "model/gltf-binary", gltf: "model/gltf+json",
  stl: "model/stl", obj: "model/obj", step: "model/step", stp: "model/step", iges: "model/iges", igs: "model/iges",
  zip: "application/zip", json: "application/json", mp4: "video/mp4",
};

/** Content-Type stored on the object, from the key's file extension. */
export function contentTypeForKey(key: string): string {
  const name = key.slice(key.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return (dot >= 0 && MIME[name.slice(dot + 1).toLowerCase()]) || "application/octet-stream";
}
