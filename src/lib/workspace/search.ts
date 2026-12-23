import "server-only";
import { db } from "../db";
import { enquiriesWhere, visibleProjectsWhere } from "../auth/permissions";
import type { SessionUser } from "../auth/session";
import { modelsVisibleWhere } from "../models/access";
import { ENQUIRY_STATUS_LABEL, PROJECT_STATUS_LABEL, industryName } from "../taxonomy";
import { clientEnquiriesWhere } from "./visibility";

export type SearchHit = { type: "project" | "enquiry" | "model"; id: string; code: string; title: string; detail: string | null; href: string };

const PER_TYPE = 8;

/**
 * Workspace search. Every query is combined with the same `where` fragment the list pages use, so a user can only
 * find records they could already open. Internal fields (notes, feasibility, contact details) are never searched
 * on behalf of a client.
 */
export async function searchWorkspace(user: SessionUser, query: string): Promise<SearchHit[]> {
  const q = query.trim().slice(0, 100);
  if (q.length < 2) return [];
  const has = { contains: q, mode: "insensitive" as const };
  const client = user.role === "CLIENT";
  const [projects, enquiries, models] = await Promise.all([
    db.project.findMany({
      where: { AND: [visibleProjectsWhere(user), { OR: [{ code: has }, { name: has }, { clientOrg: has }] }] },
      orderBy: { updatedAt: "desc" },
      take: PER_TYPE,
      select: { id: true, code: true, name: true, clientOrg: true, status: true },
    }),
    db.enquiry.findMany({
      where: {
        AND: [
          client ? clientEnquiriesWhere(user) : enquiriesWhere(user),
          { OR: client ? [{ reference: has }, { projectName: has }] : [{ reference: has }, { projectName: has }, { organisation: has }, { contactName: has }, { email: has }] },
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: PER_TYPE,
      select: { id: true, reference: true, projectName: true, organisation: true, status: true },
    }),
    db.model.findMany({
      where: { AND: [modelsVisibleWhere(user), { OR: [{ name: has }, { componentType: has }, { slug: { contains: q.toLowerCase() } }, { tags: { has: q.toLowerCase() } }] }] },
      orderBy: { updatedAt: "desc" },
      take: PER_TYPE,
      select: { id: true, name: true, componentType: true, industry: true, revisions: { orderBy: { revision: "desc" }, take: 1, select: { revision: true, sourceFormat: true } } },
    }),
  ]);
  const detail = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ") || null;
  return [
    ...projects.map((p): SearchHit => ({ type: "project", id: p.id, code: p.code, title: p.name, detail: detail(p.clientOrg, PROJECT_STATUS_LABEL[p.status]), href: `/app/projects/${p.id}` })),
    ...enquiries.map((e): SearchHit => ({ type: "enquiry", id: e.id, code: e.reference, title: e.projectName, detail: detail(client ? null : e.organisation, ENQUIRY_STATUS_LABEL[e.status]), href: `/app/enquiries/${e.id}` })),
    ...models.map((m): SearchHit => ({
      type: "model",
      id: m.id,
      code: m.revisions[0] ? `${m.revisions[0].sourceFormat} R${m.revisions[0].revision}` : "No revision",
      title: m.name,
      detail: detail(m.componentType, m.industry ? industryName(m.industry) : null),
      href: `/app/library/${m.id}`,
    })),
  ];
}
