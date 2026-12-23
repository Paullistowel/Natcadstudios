import { z } from "zod";
import { OWNERSHIP } from "../taxonomy";

/** Input validation for model metadata, revisions and saved views. Shared by API routes and forms. */

const ownershipKeys = Object.keys(OWNERSHIP) as [keyof typeof OWNERSHIP, ...(keyof typeof OWNERSHIP)[]];

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const modelMetaBase = z.object({
  name: z.string().trim().min(2, "Name is required").max(140),
  description: optText(4000),
  industry: optText(80),
  discipline: optText(80),
  componentType: optText(80),
  ownership: z.enum(ownershipKeys),
  licence: optText(200),
  attribution: optText(500),
  sourceUrl: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^https?:\/\//i.test(v), "Source URL must start with http:// or https://"),
  visibility: z.enum(["PRIVATE", "PROJECT", "PUBLIC"]),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});

export type ModelMetaInput = z.infer<typeof modelMetaBase>;

/** Cross-field rules shared by create and update. Returns issues as {path,message}. */
export function modelMetaIssues(m: Pick<ModelMetaInput, "ownership" | "licence" | "attribution" | "sourceUrl" | "visibility">, ctx: { projectId: string | null; isAdmin: boolean }) {
  const issues: { path: string; message: string }[] = [];
  if (m.ownership === "LICENSED_THIRD_PARTY" || m.ownership === "OPEN_SOURCE") {
    if (!m.licence) issues.push({ path: "licence", message: "Licence is required for third-party and open-source models." });
    if (!m.attribution) issues.push({ path: "attribution", message: "Attribution is required for third-party and open-source models." });
    if (!m.sourceUrl) issues.push({ path: "sourceUrl", message: "Source URL is required for third-party and open-source models." });
  }
  if (m.visibility === "PUBLIC" && !ctx.isAdmin) issues.push({ path: "visibility", message: "Only administrators may make a model public." });
  if (m.visibility === "PROJECT" && !ctx.projectId) issues.push({ path: "visibility", message: "Project visibility requires the model to belong to a project." });
  return issues;
}

export const revisionMetaSchema = z.object({
  label: optText(120),
  changeNote: optText(2000),
});

export const vec3Schema = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const savedViewSchema = z.object({
  name: z.string().trim().min(1).max(80),
  camera: z.object({
    position: vec3Schema,
    target: vec3Schema,
    projection: z.enum(["perspective", "orthographic"]),
    zoom: z.number().positive().max(1e6),
  }),
});

export function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20);
}
