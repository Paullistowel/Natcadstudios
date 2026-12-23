import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { sendEmail } from "@/lib/email";
import { cuidParam, ok, parseBody, projectApi, route } from "@/lib/workspace/guards";
import { reportsWhere } from "@/lib/workspace/visibility";
import { clientContacts } from "@/lib/workspace/project-data";

type Ctx = { params: Promise<{ id: string; rid: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { access } = await projectApi(id);
  const report = await db.report.findFirst({ where: { AND: [reportsWhere(access), { id: cuidParam(p.rid) }] } });
  if (!report) throw new HttpError(404, "Not found");
  return ok({ report });
});

const schema = z.object({ action: z.enum(["approve", "release", "unrelease", "reopen"]) });

/**
 * DRAFT → APPROVED (project lead / admin; not the author when another approver exists) → RELEASED (client-visible).
 */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const p = await ctx.params;
  const id = cuidParam(p.id);
  const { user } = await projectApi(id, "manage");
  const r = await db.report.findFirst({ where: { id: cuidParam(p.rid), projectId: id } });
  if (!r) throw new HttpError(404, "Not found");
  const { action } = await parseBody(req, schema);
  let notice = "";
  if (action === "approve") {
    if (r.status !== "DRAFT") throw new HttpError(409, "Only draft reports can be approved.");
    if (!r.fileId) throw new HttpError(409, "The report has no generated file.");
    let selfApproved = false;
    if (r.createdById === user.id) {
      const others = await db.user.count({
        where: {
          id: { not: user.id },
          active: true,
          OR: [{ role: "ADMIN" }, { role: "ENGINEER", memberships: { some: { projectId: id, role: "LEAD" } } }],
        },
      });
      if (others > 0) throw new HttpError(409, "Independent approval required: another project lead or an administrator must approve a report you generated.");
      selfApproved = true;
    }
    await db.report.update({ where: { id: r.id }, data: { status: "APPROVED", approvedById: user.id, approvedAt: new Date() } });
    await audit({ actorId: user.id, action: "report.approved", entityType: "report", entityId: r.id, metadata: { projectId: id, selfApproved } });
    notice = selfApproved ? "Approved (no independent approver was available; recorded as self-approval)" : "Report approved";
  } else if (action === "release") {
    if (r.status !== "APPROVED") throw new HttpError(409, "Only approved reports can be released.");
    await db.report.update({ where: { id: r.id }, data: { status: "RELEASED" } });
    const project = await db.project.findUniqueOrThrow({ where: { id }, select: { code: true, name: true } });
    const contacts = await clientContacts(id);
    const base = process.env.APP_URL || "http://localhost:3000";
    for (const c of contacts)
      await sendEmail(c.email, `Report released: ${project.code} ${r.title}`, `Hello ${c.name},\n\nThe engineering report "${r.title}" for ${project.code} ${project.name} has been released to you.\n\n${base}/app/projects/${id}/reports\n\nNatcadstudios`);
    await audit({ actorId: user.id, action: "report.released", entityType: "report", entityId: r.id, metadata: { projectId: id, notified: contacts.length } });
    notice = `Released to the client (${contacts.length} contact${contacts.length === 1 ? "" : "s"} notified)`;
  } else if (action === "unrelease") {
    if (r.status !== "RELEASED") throw new HttpError(409, "Report is not released.");
    await db.report.update({ where: { id: r.id }, data: { status: "APPROVED" } });
    await audit({ actorId: user.id, action: "report.unreleased", entityType: "report", entityId: r.id, metadata: { projectId: id } });
    notice = "Report withdrawn from the client";
  } else {
    if (r.status !== "APPROVED") throw new HttpError(409, "Only approved (unreleased) reports can be reopened.");
    await db.report.update({ where: { id: r.id }, data: { status: "DRAFT", approvedById: null, approvedAt: null } });
    await audit({ actorId: user.id, action: "report.reopened", entityType: "report", entityId: r.id, metadata: { projectId: id } });
    notice = "Report returned to draft";
  }
  return ok({ notice });
});
