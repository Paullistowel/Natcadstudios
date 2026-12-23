import Link from "next/link";
import { db } from "@/lib/db";
import { requireRolePage } from "@/lib/workspace/guards";
import { teamProjectsWhere } from "@/lib/workspace/visibility";
import { StatusBadge } from "@/components/ui/status";
import { act, Body, Empty, fmtDate, PageHeader, recordLink, SafetyNotice, Section, tbl } from "@/components/app/ui";

export const metadata = { title: "Validation" };

export default async function ValidationOverview() {
  const user = await requireRolePage(["ADMIN", "ENGINEER"]);
  const projects = await db.project.findMany({ where: teamProjectsWhere(user), select: { id: true, code: true, name: true, status: true }, orderBy: { code: "asc" } });
  const ids = projects.map((p) => p.id);
  const [groups, gaps, attention] = await Promise.all([
    db.validationCheck.groupBy({ by: ["projectId", "status"], where: { projectId: { in: ids } }, _count: true }),
    Promise.all(
      projects.map((p) =>
        db.requirement.count({ where: { projectId: p.id, status: { not: "SUPERSEDED" }, checks: { none: {} }, testCases: { none: {} } } }).then((n) => [p.id, n] as const),
      ),
    ),
    db.validationCheck.findMany({
      where: { projectId: { in: ids }, status: { in: ["FAILED", "WARNING"] } },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      take: 50,
      include: { project: { select: { id: true, code: true } }, requirement: { select: { code: true } } },
    }),
  ]);
  const gapOf = new Map(gaps);
  const n = (pid: string, s: string) => groups.find((g) => g.projectId === pid && g.status === s)?._count ?? 0;

  const STATES = [["PASSED", "Passed", "bg-ok"], ["FAILED", "Failed", "bg-bad"], ["WARNING", "Warning", "bg-warn"], ["NOT_EVALUATED", "Not evaluated", "bg-studio-metal"]] as const;
  const num = `${tbl.td} ${tbl.num} max-md:text-left!`;

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Validation" }]} title="Validation" />
      <Body>
        <Section title="By project">
          {projects.length === 0 ? (
            <Empty>No projects yet.</Empty>
          ) : (
            <div className={tbl.wrap}>
              <table className={tbl.stack}>
                <thead>
                  <tr>
                    <th className={tbl.th}>Project</th>
                    <th className={`${tbl.th} md:w-[28%]`}><span className="sr-only">Proportion</span></th>
                    {STATES.map(([k, v]) => <th key={k} className={`${tbl.th} text-right`}>{v}</th>)}
                    <th className={`${tbl.th} text-right`} title="Requirements without any check or test">No evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p) => {
                    const all = STATES.reduce((t, [k]) => t + n(p.id, k), 0);
                    const gap = gapOf.get(p.id) ?? 0;
                    return (
                      <tr key={p.id}>
                        <td className={tbl.td}><Link href={`/app/projects/${p.id}/validation`} className={recordLink}>{p.name}</Link><span className="mt-0.5 block font-mono text-[12.5px] text-studio-mute">{p.code}</span></td>
                        <td className={tbl.td} data-full>
                          <span className="mt-1.5 flex h-2 gap-[2px]" aria-hidden>{all === 0 ? <span className="flex-1 bg-studio-line" /> : STATES.map(([k, , c]) => n(p.id, k) > 0 && <span key={k} className={c} style={{ flexGrow: n(p.id, k) }} />)}</span>
                        </td>
                        {STATES.map(([k, v]) => {
                          const x = n(p.id, k);
                          return <td key={k} className={`${num} ${x === 0 ? "text-studio-mute!" : k === "FAILED" ? "text-bad!" : k === "WARNING" ? "text-warn!" : ""}`} data-label={v}>{x}</td>;
                        })}
                        <td className={`${num} ${gap ? "text-warn!" : "text-studio-mute!"}`} data-label="No evidence">{gap}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
        <Section title="Failed and warning" aside={attention.length || undefined}>
          {attention.length === 0 ? (
            <Empty>None.</Empty>
          ) : (
            <div className={tbl.wrap}>
              <table className={tbl.stack}>
                <thead>
                  <tr>
                    <th className={tbl.th}>Check</th>
                    <th className={tbl.th}>Project</th>
                    <th className={tbl.th}>Status</th>
                    <th className={`${tbl.th} text-right`}>Measured</th>
                    <th className={`${tbl.th} text-right`}>Limit</th>
                    <th className={tbl.th}>Corrective action</th>
                    <th className={tbl.th}>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {attention.map((c) => (
                    <tr key={c.id}>
                      <td className={tbl.td}><span className="font-medium">{c.name}</span>{c.requirement && <span className="mt-0.5 block font-mono text-[12.5px] text-studio-mute">{c.requirement.code}</span>}</td>
                      <td className={tbl.td} data-label="Project"><Link href={`/app/projects/${c.project.id}/validation?status=${c.status}`} className={`${act} font-mono`}>{c.project.code}</Link></td>
                      <td className={tbl.td} data-label="Status"><StatusBadge status={c.status} /></td>
                      <td className={num} data-label="Measured">{c.measuredValue !== null ? `${Number(c.measuredValue.toPrecision(5))} ${c.unit ?? ""}` : "—"}</td>
                      <td className={num} data-label="Limit">{c.threshold !== null ? `${c.comparator ?? ""} ${c.threshold}` : "—"}</td>
                      <td className={`${tbl.td} max-w-xs`} data-full data-label="Corrective action">{c.correctiveAction ?? <span className="text-studio-mute">None recorded</span>}</td>
                      <td className={tbl.td} data-label="Updated">{fmtDate(c.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
        <SafetyNotice />
      </Body>
    </>
  );
}
