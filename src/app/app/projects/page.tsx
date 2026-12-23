import Link from "next/link";
import type { Prisma, ProjectStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth/session";
import { visibleProjectsWhere } from "@/lib/auth/permissions";
import { PROJECT_STATUS_LABEL, industryName } from "@/lib/taxonomy";
import { Body, Empty, FilterField, fmtDate, MilestoneTrack, PageHeader, PROJECT_TONE, recordLink, Tag, tbl } from "@/components/app/ui";
import { FilterBar } from "@/components/app/filter-bar";
import { EmptyState } from "@/components/app/ui/empty-state";
import { LinkTabs } from "@/components/app/ui/tabs";
import { Input } from "@/components/ui/field";

export const metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const user = await requireUserPage();
  const sp = await searchParams;
  const and: Prisma.ProjectWhereInput[] = [visibleProjectsWhere(user)];
  if (sp.status && sp.status in PROJECT_STATUS_LABEL) and.push({ status: sp.status as ProjectStatus });
  const q = sp.q?.trim().slice(0, 100);
  if (q) and.push({ OR: [{ code: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }, { clientOrg: { contains: q, mode: "insensitive" } }] });
  const [projects, counts] = await Promise.all([db.project.findMany({
    where: { AND: and },
    orderBy: { createdAt: "desc" },
    include: {
      milestones: { select: { title: true, status: true }, orderBy: [{ sortOrder: "asc" }, { dueDate: "asc" }] },
      members: { where: { role: "LEAD" }, select: { user: { select: { name: true } } } },
    },
  }), db.project.groupBy({ by: ["status"], where: visibleProjectsWhere(user), _count: true })]);
  const client = user.role === "CLIENT";
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const total = counts.reduce((n, c) => n + c._count, 0);
  const status = sp.status && sp.status in PROJECT_STATUS_LABEL ? sp.status : "";
  const href = (s: string) => {
    const u = new URLSearchParams();
    if (s) u.set("status", s);
    if (q) u.set("q", q);
    const str = u.toString();
    return `/app/projects${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Workspace", href: "/app" }, { label: "Projects" }]}
        title="Projects"
        count={total}
      >
        {total > 0 && (
          <LinkTabs
            className="mt-8"
            label="Project status"
            items={[
              { key: "all", href: href(""), label: "All", active: !status, count: total },
              ...Object.entries(PROJECT_STATUS_LABEL).filter(([k]) => countOf(k) > 0 || k === status).map(([k, v]) => ({ key: k, href: href(k), label: v, active: status === k, count: countOf(k) })),
            ]}
          />
        )}
      </PageHeader>
      <Body className="space-y-8">
        {total > 0 && (
          <FilterBar clearHref={status ? `/app/projects?status=${status}` : "/app/projects"} active={Boolean(q)} hidden={{ status }} label="Filter projects">
            <FilterField label="Search" className="col-span-2 md:w-72"><Input tone="studio" name="q" defaultValue={q} placeholder="Code, name or client" /></FilterField>
          </FilterBar>
        )}
        {projects.length === 0 ? (
          total > 0 ? (
            <Empty>No projects match these filters.</Empty>
          ) : (
            <EmptyState image="gearset-low" title="No projects yet">
              {client
                ? "A project opens once an enquiry is commissioned."
                : "Convert an approved enquiry to create one."}
            </EmptyState>
          )
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Project</th>
                  <th className={tbl.th}>{client ? "Industry" : "Client"}</th>
                  <th className={tbl.th}>Lead</th>
                  <th className={tbl.th}>Status</th>
                  <th className={`${tbl.th} md:w-56`}>Milestones</th>
                  <th className={`${tbl.th} md:text-right`}>Due</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className={tbl.td}>
                      <Link href={`/app/projects/${p.id}`} className={recordLink}>{p.name}</Link>
                      <span className="mt-0.5 block font-mono text-[12.5px] text-studio-mute">{p.code}</span>
                    </td>
                    <td className={tbl.td} data-label={client ? "Industry" : "Client"}>
                      {client ? industryName(p.industry) : p.clientOrg ?? "Not given"}
                      {!client && <span className="mt-0.5 block text-[12.5px] text-studio-mute">{industryName(p.industry)}</span>}
                    </td>
                    <td className={tbl.td} data-label="Lead">{p.members.map((m) => m.user.name).join(", ") || "Not assigned"}</td>
                    <td className={tbl.td} data-label="Status"><Tag tone={PROJECT_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Tag></td>
                    <td className={tbl.td} data-label="Milestones">
                      <MilestoneTrack statuses={p.milestones.map((m) => m.status)} className="md:mt-1" />
                      <span className="mt-1.5 block text-[12.5px] text-studio-mute">{p.milestones.length > 0 && (p.milestones.find((m) => m.status !== "COMPLETE") ? `Next: ${p.milestones.find((m) => m.status !== "COMPLETE")!.title}` : "All complete")}</span>
                    </td>
                    <td className={`${tbl.td} whitespace-nowrap md:text-right`} data-label="Due">{fmtDate(p.dueDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Body>
    </>
  );
}
