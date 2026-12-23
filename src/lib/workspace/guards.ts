import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { NextResponse } from "next/server";
import { z, type ZodType } from "zod";
import type { Role } from "@prisma/client";
import { getProjectAccess, type ProjectAccess } from "../auth/permissions";
import { getCurrentUser, requireUserPage, type SessionUser } from "../auth/session";
import { HttpError, zodDetails } from "../http";

/**
 * Page guard: signed-out → /login; wrong role → 404 (admin/staff pages do not reveal themselves).
 */
export async function requireRolePage(roles: Role[]): Promise<SessionUser> {
  const user = await requireUserPage();
  if (!roles.includes(user.role)) notFound();
  return user;
}

const projectAccessCached = cache(async (userId: string, projectId: string) => {
  const user = await getCurrentUser();
  if (!user || user.id !== userId) return null;
  return getProjectAccess(user, projectId);
});

/** Page guard for project pages: 404 for anyone without the requested level of access. */
export async function projectPage(projectId: string, need: "view" | "edit" | "manage" = "view") {
  const user = await requireUserPage();
  const access = await projectAccessCached(user.id, projectId);
  if (!access) notFound();
  if (need === "edit" && !access.canEdit) notFound();
  if (need === "manage" && !access.canManage) notFound();
  return { user, access };
}

/** API guard: 401 when signed out, 404 when the role may not use this endpoint. */
export async function requireRoleApi(roles: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Authentication required");
  if (!roles.includes(user.role)) throw new HttpError(404, "Not found");
  return user;
}

export async function requireSignedIn(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Authentication required");
  return user;
}

/** Project API guard. Non-members (and clients asking for team-only operations) get 404. */
export async function projectApi(projectId: string, need: "view" | "edit" | "manage" = "view"): Promise<{ user: SessionUser; access: ProjectAccess }> {
  const user = await requireSignedIn();
  const access = await getProjectAccess(user, projectId);
  if (!access) throw new HttpError(404, "Project not found");
  if (need !== "view" && !access.isTeam) throw new HttpError(404, "Not found");
  if (need === "edit" && !access.canEdit) throw new HttpError(403, "Insufficient permissions");
  if (need === "manage" && !access.canManage) throw new HttpError(403, "Only the project lead or an administrator can do this.");
  return { user, access };
}

export class ValidationError extends HttpError {
  constructor(public details: unknown) {
    super(400, "Please check the highlighted fields");
  }
}

/** Reads a JSON or form (urlencoded/multipart) body into a plain object. Files are preserved. */
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const j = await req.json().catch(() => null);
    if (!j || typeof j !== "object" || Array.isArray(j)) throw new HttpError(400, "Invalid JSON body");
    return j as Record<string, unknown>;
  }
  if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    const fd = await req.formData().catch(() => null);
    if (!fd) throw new HttpError(400, "Invalid form body");
    const out: Record<string, unknown> = {};
    for (const [k, v] of fd.entries()) {
      if (v instanceof File && v.size === 0 && !v.name) continue;
      if (k in out) out[k] = ([] as unknown[]).concat(out[k], v);
      else out[k] = v;
    }
    return out;
  }
  return {};
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const raw = await readBody(req);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ValidationError(zodDetails(parsed.error));
  return parsed.data;
}

/** Partial update: validates with `schema.partial()` and keeps only the keys actually present in the request. */
export async function parseBodyPartial<S extends z.ZodObject>(req: Request, schema: S): Promise<Partial<z.infer<S>>> {
  const raw = await readBody(req);
  const parsed = schema.partial().safeParse(raw);
  if (!parsed.success) throw new ValidationError(zodDetails(parsed.error));
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(raw)) if (k in schema.shape) out[k] = (parsed.data as Record<string, unknown>)[k];
  return out as Partial<z.infer<S>>;
}

export function ok(data: Record<string, unknown> = {}, status = 200) {
  return NextResponse.json({ ok: true, ...data }, { status });
}

/** Like http.handle() but also returns zod field details. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof ValidationError) return NextResponse.json({ error: err.message, details: err.details }, { status: 400 });
      if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
      console.error("[workspace api] unhandled error", err);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  };
}

// ── zod helpers accepting both JSON values and form strings ──────

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);

export const zf = {
  str: (max = 500) => z.string().trim().min(1, "Required").max(max),
  optStr: (max = 5000) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable()).optional(),
  num: () => z.preprocess((v) => (v === "" || v === null || v === undefined ? null : typeof v === "string" ? Number(v) : v), z.number().finite().nullable()).optional(),
  int: (min = 0, max = 1_000_000_000) =>
    z.preprocess((v) => (v === "" || v === null || v === undefined ? null : typeof v === "string" ? Number(v) : v), z.number().int().min(min).max(max).nullable()).optional(),
  /** Checkbox-friendly boolean. Arrays (hidden "false" + checkbox "true") resolve to the last value. */
  bool: () =>
    z.preprocess((v) => {
      const x = Array.isArray(v) ? v[v.length - 1] : v;
      return x === true || x === "on" || x === "true" || x === "1";
    }, z.boolean()),
  date: () =>
    z
      .preprocess((v) => {
        if (v === "" || v === null || v === undefined) return null;
        const str = String(v);
        // datetime-local inputs carry no zone; the workspace labels them as UTC.
        const d = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(str) ? `${str}Z` : str);
        return Number.isNaN(d.getTime()) ? "invalid" : d;
      }, z.date({ message: "Invalid date" }).nullable())
      .optional(),
  id: () => z.string().trim().min(1).max(64),
  ids: () => z.preprocess((v) => (v === undefined || v === "" ? [] : Array.isArray(v) ? v : [v]), z.array(z.string().min(1).max(64)).max(100)),
};

export function cuidParam(id: string) {
  if (!/^[a-z0-9]{8,40}$/i.test(id)) throw new HttpError(404, "Not found");
  return id;
}
