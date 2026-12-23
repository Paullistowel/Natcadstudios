import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireRolePage } from "@/lib/workspace/guards";
import { act, Body, Empty, FilterField, PageHeader, tbl } from "@/components/app/ui";
import { FilterBar } from "@/components/app/filter-bar";
import { Input, Select } from "@/components/ui/field";

export const metadata = { title: "Audit log" };

const PAGE = 50;
type SP = Promise<{ action?: string; entity?: string; entityId?: string; actor?: string; from?: string; to?: string; page?: string }>;

export default async function AuditPage({ searchParams }: { searchParams: SP }) {
  await requireRolePage(["ADMIN"]);
  const sp = await searchParams;
  const page = Math.max(1, Math.min(10000, Number(sp.page) || 1));
  const and: Prisma.AuditLogWhereInput[] = [];
  if (sp.action) and.push({ action: { startsWith: sp.action.slice(0, 80) } });
  if (sp.entity) and.push({ entityType: sp.entity.slice(0, 80) });
  if (sp.entityId) and.push({ entityId: sp.entityId.slice(0, 64) });
  if (sp.actor) and.push({ actorId: sp.actor.slice(0, 64) });
  const from = sp.from ? new Date(sp.from) : null;
  const to = sp.to ? new Date(`${sp.to}T23:59:59.999Z`) : null;
  if (from && !Number.isNaN(from.getTime())) and.push({ createdAt: { gte: from } });
  if (to && !Number.isNaN(to.getTime())) and.push({ createdAt: { lte: to } });
  const where = { AND: and };
  const [rows, total, entityTypes, actors] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { actor: { select: { name: true, email: true } } } }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ["entityType"], select: { entityType: true }, orderBy: { entityType: "asc" } }),
    db.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v && k !== "page") u.set(k, v);
    u.set("page", String(p));
    return `?${u}`;
  };

  const days = [...new Set(rows.map((r) => r.createdAt.toISOString().slice(0, 10)))];
  const active = Boolean(sp.action || sp.entity || sp.entityId || sp.actor || sp.from || sp.to);

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Audit log" }]} title="Audit log" count={total} />
      <Body className="space-y-8">
        <FilterBar clearHref="/app/admin/audit" active={active} label="Filter audit log">
          <FilterField label="Action starts with" className="col-span-2 md:w-48"><Input tone="studio" name="action" defaultValue={sp.action} placeholder="enquiry." /></FilterField>
          <FilterField label="Entity" className="md:w-40"><Select tone="studio" name="entity" defaultValue={sp.entity ?? ""}><option value="">All</option>{entityTypes.map((e) => <option key={e.entityType} value={e.entityType}>{e.entityType}</option>)}</Select></FilterField>
          <FilterField label="Entity id" className="md:w-44"><Input tone="studio" name="entityId" defaultValue={sp.entityId} /></FilterField>
          <FilterField label="User" className="md:w-40"><Select tone="studio" name="actor" defaultValue={sp.actor ?? ""}><option value="">Anyone</option>{actors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></FilterField>
          <FilterField label="From" className="md:w-36"><Input tone="studio" type="date" name="from" defaultValue={sp.from} /></FilterField>
          <FilterField label="To" className="md:w-36"><Input tone="studio" type="date" name="to" defaultValue={sp.to} /></FilterField>
        </FilterBar>

        {rows.length === 0 ? (
          <Empty>No entries match these filters.</Empty>
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Time, UTC</th>
                  <th className={tbl.th}>Action</th>
                  <th className={tbl.th}>User</th>
                  <th className={tbl.th}>Entity</th>
                  <th className={tbl.th}>IP</th>
                  <th className={tbl.th}>Data</th>
                </tr>
              </thead>
              {days.map((d) => (
                <tbody key={d}>
                  <tr><th scope="rowgroup" colSpan={6} className="border-b border-studio-line pb-2 pt-5 text-left text-[13px] font-medium">{new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</th></tr>
                  {rows.filter((r) => r.createdAt.toISOString().startsWith(d)).map((r) => (
                    <tr key={r.id}>
                      <td className={`${tbl.td} py-2! font-mono text-[12.5px]`}>{r.createdAt.toISOString().slice(11, 19)}</td>
                      <td className={`${tbl.td} py-2! break-all font-mono text-[12.5px] font-medium`} data-full>{r.action}</td>
                      <td className={`${tbl.td} py-2!`} data-label="User">{r.actor?.name ?? <span className="text-studio-mute">System</span>}</td>
                      <td className={`${tbl.td} py-2!`} data-label="Entity">{r.entityType}{r.entityId && <Link href={`?entity=${encodeURIComponent(r.entityType)}&entityId=${r.entityId}`} className={`${act} ml-2 font-mono text-[12.5px]`} title={r.entityId}>{r.entityId.slice(-8)}</Link>}</td>
                      <td className={`${tbl.td} py-2! font-mono text-[12.5px] text-studio-mute`} data-label="IP" data-blank={!r.ip || undefined}>{r.ip ?? "—"}</td>
                      <td className={`${tbl.td} max-w-[26rem] py-2!`} data-full data-blank={!r.metadata || undefined}>
                        {r.metadata ? (
                          <details>
                            <summary className="cursor-pointer text-[13px] text-studio-mute max-md:min-h-11">View</summary>
                            <pre className="mt-2 whitespace-pre-wrap break-all bg-studio-raised p-3 font-mono text-[12px]">{JSON.stringify(r.metadata, null, 2)}</pre>
                          </details>
                        ) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-between gap-4 text-[13px]">
            {page > 1 ? <Link href={qs(page - 1)} className={act}>Newer</Link> : <span className="text-studio-mute">Newer</span>}
            <span className="tabular-nums text-studio-mute">{page} of {pages}</span>
            {page < pages ? <Link href={qs(page + 1)} className={act}>Older</Link> : <span className="text-studio-mute">Older</span>}
          </nav>
        )}
      </Body>
    </>
  );
}
