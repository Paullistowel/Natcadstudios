/** Upload policy: allow-listed extensions per purpose, with size caps. Shared by client and server. */

export const MB = 1024 * 1024;

export const CAD_EXTENSIONS = ["step", "stp", "iges", "igs", "brep", "stl", "obj", "glb", "gltf"] as const;
export const DOC_EXTENSIONS = ["pdf", "png", "jpg", "jpeg", "webp", "txt", "csv", "dxf", "docx", "xlsx"] as const;

export const UPLOAD_POLICIES = {
  ENQUIRY_REFERENCE: { extensions: [...CAD_EXTENSIONS, ...DOC_EXTENSIONS, "zip"], maxBytes: 50 * MB, maxFiles: 8 },
  MODEL_SOURCE: { extensions: [...CAD_EXTENSIONS], maxBytes: 200 * MB, maxFiles: 1 },
  TEST_EVIDENCE: { extensions: [...DOC_EXTENSIONS, "zip", "mp4"], maxBytes: 100 * MB, maxFiles: 10 },
  DELIVERABLE: { extensions: [...CAD_EXTENSIONS, ...DOC_EXTENSIONS, "zip"], maxBytes: 500 * MB, maxFiles: 1 },
  IMAGE: { extensions: ["png", "jpg", "jpeg", "webp"], maxBytes: 15 * MB, maxFiles: 12 },
} as const;

export type UploadPurpose = keyof typeof UPLOAD_POLICIES;

export function extensionOf(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export function checkUpload(purpose: UploadPurpose, name: string, size: number): string | null {
  const policy = UPLOAD_POLICIES[purpose];
  const ext = extensionOf(name);
  if (!(policy.extensions as readonly string[]).includes(ext)) {
    return `File type .${ext || "?"} is not permitted. Allowed: ${policy.extensions.join(", ")}`;
  }
  if (size <= 0) return "File is empty";
  if (size > policy.maxBytes) return `File exceeds the ${Math.round(policy.maxBytes / MB)} MB limit`;
  return null;
}

export function cadFormatOf(name: string): string | null {
  const ext = extensionOf(name);
  const map: Record<string, string> = {
    step: "STEP", stp: "STEP", iges: "IGES", igs: "IGES", brep: "BREP",
    stl: "STL", obj: "OBJ", glb: "GLB", gltf: "GLTF",
  };
  return map[ext] ?? null;
}
