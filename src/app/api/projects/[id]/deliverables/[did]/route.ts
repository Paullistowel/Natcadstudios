import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { sendEmail } from "@/lib/email";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";
import { deliverablesWhere } from "@/lib/workspace/visibility";
import { clientContacts } from "@/lib/workspace/project-data";

type Ctx = { params: Promise<{ id: string; did: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { access } = await projectApi(id);
  const deliverable = await db.deliverable.findFirst({ where: { AND: [deliverablesWhere(access), { id: cuidParam(p.did) }] } });
  if (!deliverable) throw new HttpError(404, "Not found");
  return ok({ deliverable });
});

/** Release / unrelease to the client: project lead or administrator. */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, "manage");
  const d = await db.deliverable.findFirst({ where: { id: cuidParam(p.did), projectId: id } });
  if (!d) throw new HttpError(404, "Not found");
  const { released } = await parseBody(req, z.object({ released: zf.bool() }));
  if (released === d.released) return ok({ notice: released ? "Already released" : "Already unreleased" });
  await db.deliverable.update({ where: { id: d.id }, data: released ? { released: true, releasedAt: new Date(), releasedById: user.id } : { released: false, releasedAt: null, releasedById: null } });
  let notified = 0;
  if (released) {
    const project = await db.project.findUniqueOrThrow({ where: { id }, select: { code: true, name: true } });
    const contacts = await clientContacts(id);
    const base = process.env.APP_URL || "http://localhost:3000";
    for (const c of contacts)
      await sendEmail(c.email, `Deliverable released: ${project.code} ${d.title}`, `Hello ${c.name},\n\n"${d.title}" has been released for ${project.code} ${project.name}.\n\n${base}/app/projects/${id}/deliverables\n\nNatcadstudios`);
    notified = contacts.length;
  }
  await audit({ actorId: user.id, action: released ? "deliverable.released" : "deliverable.unreleased", entityType: "deliverable", entityId: d.id, metadata: { projectId: id, notified } });
  return ok({ notice: released ? `Released (${notified} client contact${notified === 1 ? "" : "s"} notified)` : "Withdrawn from the client" });
});

/** Delete an unreleased deliverable record (the stored file is kept for audit). */
export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, "edit");
  const d = await db.deliverable.findFirst({ where: { id: cuidParam(p.did), projectId: id } });
  if (!d) throw new HttpError(404, "Not found");
  if (d.released) throw new HttpError(409, "Unrelease the deliverable before deleting it.");
  await db.deliverable.delete({ where: { id: d.id } });
  await audit({ actorId: user.id, action: "deliverable.deleted", entityType: "deliverable", entityId: d.id, metadata: { projectId: id, fileId: d.fileId, title: d.title } });
  return ok({ notice: "Deliverable removed" });
});
