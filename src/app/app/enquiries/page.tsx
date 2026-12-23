import Link from "next/link";
import type { EnquiryStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth/session";
import { enquiriesWhere } from "@/lib/auth/permissions";
import { ENQUIRY_STATUS_LABEL, INDUSTRIES, industryName } from "@/lib/taxonomy";
import { clientEnquiriesWhere } from "@/lib/workspace/visibility";
import { Body, Empty, ENQUIRY_TONE, FilterField, fmtDate, PageHeader, recordLink, Tag, tbl } from "@/components/app/ui";
import { FilterBar } from "@/components/app/filter-bar";
import { EmptyState } from "@/components/app/ui/empty-state";
import { LinkTabs } from "@/components/app/ui/tabs";
import { Input, Select } from "@/components/ui/field";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Enquiries" };

type SP = Promise<{ status?: string; assignee?: string; industry?: string; q?: string }>;

export default async function EnquiriesPage({ searchParams }: { searchParams: SP }) {
  const user = await requireUserPage();
  const sp = await searchParams;

  if (user.role === "CLIENT") {
    const rows = await db.enquiry.findMany({ where: clientEnquiriesWhere(user), orderBy: { createdAt: "desc" }, select: { id: true, reference: true, projectName: true, status: true, createdAt: true, updatedAt: true } });
    return (
      <>
        <PageHeader
          crumbs={[{ label: "Workspace", href: "/app" }, { label: "Enquiries" }]}
          title="Enquiries"
          count={rows.length}
          actions={<ButtonLink href="/commission" variant="action" size="sm">New enquiry</ButtonLink>}
        />
        <Body>
          {rows.length === 0 ? (
            <EmptyState image="exploded-wide" title="No enquiries yet" action={<ButtonLink href="/commission" variant="studio-ghost" size="sm">New enquiry</ButtonLink>}>
              Submitted briefs and replies appear here.
            </EmptyState>
          ) : (
            <div className={tbl.wrap}>
              <table className={tbl.stack}>
                <thead>
                  <tr>
                    <th className={tbl.th}>Project</th>
                    <th className={tbl.th}>Reference</th>
                    <th className={tbl.th}>Status</th>
                    <th className={tbl.th}>Submitted</th>
                    <th className={tbl.th}>Last activity</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => (
                    <tr key={e.id}>
                      <td className={tbl.td}><Link href={`/app/enquiries/${e.id}`} className={recordLink}>{e.projectName}</Link></td>
                      <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Reference">{e.reference}</td>
                      <td className={tbl.td} data-label="Status"><Tag tone={ENQUIRY_TONE[e.status]}>{ENQUIRY_STATUS_LABEL[e.status]}</Tag></td>
                      <td className={tbl.td} data-label="Submitted">{fmtDate(e.createdAt)}</td>
                      <td className={tbl.td} data-label="Last activity">{fmtDate(e.updatedAt)}</td>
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

  const and: Prisma.EnquiryWhereInput[] = [enquiriesWhere(user)];
  if (sp.status && sp.status in ENQUIRY_STATUS_LABEL) and.push({ status: sp.status as EnquiryStatus });
  if (sp.assignee === "none") and.push({ assigneeId: null });
  else if (sp.assignee) and.push({ assigneeId: sp.assignee });
  if (sp.industry) and.push({ industry: sp.industry });
  const q = sp.q?.trim().slice(0, 100);
  if (q)
    and.push({
      OR: ["reference", "projectName", "organisation", "contactName", "email"].map((f) => ({ [f]: { contains: q, mode: "insensitive" } })) as Prisma.EnquiryWhereInput[],
    });

  const [rows, staff, counts] = await Promise.all([
    db.enquiry.findMany({
      where: { AND: and },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { assignee: { select: { name: true } }, _count: { select: { files: true } } },
    }),
    db.user.findMany({ where: { role: { in: ["ADMIN", "ENGINEER"] }, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.enquiry.groupBy({ by: ["status"], where: enquiriesWhere(user), _count: true }),
  ]);
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;

  const status = sp.status && sp.status in ENQUIRY_STATUS_LABEL ? sp.status : "";
  const total = counts.reduce((n, c) => n + c._count, 0);
  const filtered = Boolean(q || sp.assignee || sp.industry);
  const statusHref = (s: string) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, assignee: sp.assignee, industry: sp.industry, status: s })) if (v) u.set(k, v);
    const str = u.toString();
    return `/app/enquiries${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Workspace", href: "/app" }, { label: "Enquiries" }]}
        title="Enquiries"
        count={total}
      >
        <LinkTabs
          className="mt-8"
          label="Enquiry status"
          items={[
            { key: "all", href: statusHref(""), label: "All", active: !status, count: total },
            ...Object.entries(ENQUIRY_STATUS_LABEL)
              .filter(([k]) => countOf(k) > 0 || k === status)
              .map(([k, v]) => ({ key: k, href: statusHref(k), label: v, active: status === k, count: countOf(k) })),
          ]}
        />
      </PageHeader>
      <Body className="space-y-8">
        <FilterBar clearHref={statusHref("").split("?")[0] + (status ? `?status=${status}` : "")} active={filtered} hidden={{ status }} label="Filter enquiries">
          <FilterField label="Search" className="col-span-2 md:w-72"><Input tone="studio" name="q" defaultValue={q} placeholder="Reference, project, organisation, contact" /></FilterField>
          <FilterField label="Assignee" className="md:w-44">
            <Select tone="studio" name="assignee" defaultValue={sp.assignee ?? ""}>
              <option value="">Anyone</option>
              <option value="none">Unassigned</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </FilterField>
          <FilterField label="Industry" className="md:w-56">
            <Select tone="studio" name="industry" defaultValue={sp.industry ?? ""}>
              <option value="">All industries</option>
              {INDUSTRIES.map((i) => <option key={i.slug} value={i.slug}>{i.name}</option>)}
            </Select>
          </FilterField>
        </FilterBar>

        {rows.length === 0 ? (
          filtered || status ? (
            <Empty>No enquiries match these filters.</Empty>
          ) : (
            <EmptyState image="exploded-wide" title="No enquiries yet">
              Briefs from the commissioning form appear here.
            </EmptyState>
          )
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Project</th>
                  <th className={tbl.th}>Client</th>
                  <th className={tbl.th}>Industry</th>
                  <th className={tbl.th}>Status</th>
                  <th className={tbl.th}>Assignee</th>
                  <th className={`${tbl.th} md:text-right`}>Files</th>
                  <th className={`${tbl.th} md:text-right`}>Received</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td className={tbl.td}>
                      <Link href={`/app/enquiries/${e.id}`} className={recordLink}>{e.projectName}</Link>
                      <span className="mt-0.5 block font-mono text-[12.5px] text-studio-mute">{e.reference}</span>
                    </td>
                    <td className={tbl.td} data-label="Client">
                      {e.organisation ?? "Not given"}
                      <span className="mt-0.5 block text-[12.5px] text-studio-mute">{e.contactName}</span>
                    </td>
                    <td className={tbl.td} data-label="Industry">{industryName(e.industry)}</td>
                    <td className={tbl.td} data-label="Status"><Tag tone={ENQUIRY_TONE[e.status]}>{ENQUIRY_STATUS_LABEL[e.status]}</Tag></td>
                    <td className={tbl.td} data-label="Assignee">{e.assignee?.name ?? <span className="text-studio-mute">Unassigned</span>}</td>
                    <td className={`${tbl.td} tabular-nums md:text-right`} data-label="Files">{e._count.files}</td>
                    <td className={`${tbl.td} whitespace-nowrap md:text-right`} data-label="Received">{fmtDate(e.createdAt)}</td>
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
