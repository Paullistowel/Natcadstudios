import { resultHeadline } from "@/lib/simulation/headline";
import Link from "next/link";
import type { JobStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireRolePage } from "@/lib/workspace/guards";
import { staffJobsWhere, teamProjectsWhere } from "@/lib/workspace/visibility";
import { StatusBadge } from "@/components/ui/status";
import { act, Body, Empty, FilterField, PageHeader, recordLink, tbl } from "@/components/app/ui";
import { FilterBar } from "@/components/app/filter-bar";
import { LinkTabs } from "@/components/app/ui/tabs";
import { JobLive } from "@/components/simulation/job-live";
import { STUDY_TYPE_LABELS } from "@/lib/simulation/config";
import { EmptyState } from "@/components/app/ui/empty-state";
import { Input, Select } from "@/components/ui/field";

export const metadata = { title: "Simulation jobs" };

const STATUSES = ["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"] as const;

const day = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const clock = (d: Date | null) => (d ? d.toISOString().slice(11, 19) : "—");

/** Wall-clock solve time from the worker's own start and finish stamps. */
function duration(a: Date | null, b: Date | null) {
  if (!a || !b) return "—";
  const s = Math.max(0, (b.getTime() - a.getTime()) / 1000);
  return s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}

type SP = Promise<{ status?: string; project?: string; q?: string }>;

export default async function JobsPage({ searchParams }: { searchParams: SP }) {
  const user = await requireRolePage(["ADMIN", "ENGINEER"]);
  const sp = await searchParams;
  const and: Prisma.SimulationJobWhereInput[] = [staffJobsWhere(user)];
  if (sp.status && (STATUSES as readonly string[]).includes(sp.status)) and.push({ status: sp.status as JobStatus });
  if (sp.project === "none") and.push({ study: { projectId: null } });
  else if (sp.project) and.push({ study: { projectId: sp.project } });
  const q = sp.q?.trim().slice(0, 80);
  if (q) and.push({ OR: [{ id: { startsWith: q } }, { study: { name: { contains: q, mode: "insensitive" } } }, { workerId: { contains: q } }] });

  const [jobs, projects, counts] = await Promise.all([
    db.simulationJob.findMany({
      where: { AND: and },
      orderBy: { queuedAt: "desc" },
      take: 200,
      include: {
        study: { select: { id: true, name: true, type: true, projectId: true, project: { select: { code: true } }, revision: { select: { revision: true, model: { select: { slug: true, name: true } } } } } },
        result: { select: { maxVonMisesMpa: true, maxDisplacementMm: true, metrics: true } },
      },
    }),
    db.project.findMany({ where: teamProjectsWhere(user), select: { id: true, code: true }, orderBy: { code: "asc" } }),
    db.simulationJob.groupBy({ by: ["status"], where: staffJobsWhere(user), _count: true }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;

  const total = counts.reduce((n, c) => n + c._count, 0);
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? sp.status! : "";
  const filtered = Boolean(q || sp.project);
  const href = (s: string) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, project: sp.project, status: s })) if (v) u.set(k, v);
    return `/app/jobs${u.size ? `?${u}` : ""}`;
  };
  const live = jobs.filter((j) => j.status === "QUEUED" || j.status === "RUNNING");
  const done = jobs.filter((j) => j.status !== "QUEUED" && j.status !== "RUNNING");
  const days = [...new Set(done.map((j) => day(j.queuedAt)))];
  const viewHref = (j: (typeof jobs)[number]) => (j.study.projectId ? `/app/projects/${j.study.projectId}/simulation#study-${j.study.id}` : `/studio/${j.study.revision.model.slug}?mode=RESULTS&job=${j.id}`);

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Simulation jobs" }]} title="Simulation jobs" count={total}>
        <LinkTabs
          className="mt-8"
          label="Job status"
          items={[
            { key: "all", href: href(""), label: "All", active: !status, count: total },
            ...STATUSES.filter((x) => count(x) > 0 || x === status).map((x) => ({ key: x, href: href(x), label: x.charAt(0) + x.slice(1).toLowerCase(), active: status === x, count: count(x) })),
          ]}
        />
      </PageHeader>
      <Body className="space-y-8">
        <FilterBar clearHref={status ? `/app/jobs?status=${status}` : "/app/jobs"} active={filtered} hidden={{ status }} label="Filter jobs">
          <FilterField label="Search" className="col-span-2 md:w-64"><Input tone="studio" name="q" defaultValue={q} placeholder="Job, study or worker" /></FilterField>
          <FilterField label="Project" className="md:w-44">
            <Select tone="studio" name="project" defaultValue={sp.project ?? ""}>
              <option value="">All</option>
              <option value="none">Library</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
            </Select>
          </FilterField>
        </FilterBar>

        {live.length > 0 && (
          <ul className="grid gap-x-10 md:grid-cols-2">
            {live.map((j) => (
              <li key={j.id} className="border-t-2 border-studio-cyan py-4">
                <div className="mb-2 flex items-baseline justify-between gap-4"><Link href={viewHref(j)} prefetch={false} className={recordLink}>{j.study.name}</Link><span className="font-mono text-[12.5px] text-studio-mute">{j.study.project?.code ?? "Library"}, {j.id.slice(0, 10)}</span></div>
                <JobLive jobId={j.id} canCancel initial={{ status: j.status, stage: j.stage, progress: j.progress, cancelRequested: j.cancelRequested, error: j.error }} />
              </li>
            ))}
          </ul>
        )}

        {jobs.length === 0 ? (
          filtered || status ? <Empty>No jobs match these filters.</Empty> : <EmptyState image="fan-pod-close" title="No jobs yet">Jobs appear when a study is submitted from the Studio.</EmptyState>
        ) : (
          done.length > 0 && (
            <div className={tbl.wrap}>
              <table className={tbl.stack}>
                <thead>
                  <tr>
                    <th className={tbl.th}>Finished, UTC</th>
                    <th className={tbl.th}>Study</th>
                    <th className={tbl.th}>Job</th>
                    <th className={tbl.th}>Status</th>
                    <th className={`${tbl.th} text-right`}>Solve time</th>
                    <th className={tbl.th}>Result</th>
                    <th className={tbl.th}>Worker</th>
                  </tr>
                </thead>
                {days.map((d) => (
                  <tbody key={d}>
                    <tr><th scope="rowgroup" colSpan={7} className="border-b border-studio-line pb-2 pt-5 text-left text-[13px] font-medium">{d}</th></tr>
                    {done.filter((j) => day(j.queuedAt) === d).map((j) => {
                      const head = j.result ? resultHeadline(j.study.type, j.result) : null;
                      return (
                        <tr key={j.id}>
                          <td className={`${tbl.td} font-mono text-[12.5px]`} title={`Queued ${clock(j.queuedAt)}, started ${clock(j.startedAt)}`}>{clock(j.finishedAt)}</td>
                          <td className={tbl.td} data-full>
                            <Link href={viewHref(j)} prefetch={false} className={recordLink}>{j.study.name}</Link>
                            <span className="mt-0.5 block text-[12.5px] text-studio-mute">{j.study.revision.model.name} R{j.study.revision.revision}, {(STUDY_TYPE_LABELS[j.study.type]?.short ?? j.study.type).toLowerCase()}</span>
                          </td>
                          <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Job"><span title={j.id}>{j.id.slice(0, 10)}</span>{j.study.projectId && <span className="mt-0.5 block"><Link href={`/app/projects/${j.study.projectId}`} className={`${act} font-mono text-[12.5px]!`}>{j.study.project?.code}</Link></span>}</td>
                          <td className={tbl.td} data-label="Status"><StatusBadge status={j.status} />{j.error && <span className={`mt-0.5 line-clamp-2 max-w-56 text-[12.5px] ${j.status === "FAILED" ? "text-bad" : "text-studio-mute"}`} title={j.error}>{j.error}</span>}</td>
                          <td className={`${tbl.td} ${tbl.num} max-md:text-left!`} data-label="Solve time">{duration(j.startedAt, j.finishedAt)}</td>
                          <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Result" data-blank={!head || undefined}>{head ? <>{head.primary}{head.secondary && <span className="mt-0.5 block text-studio-mute">{head.secondary}</span>}</> : "—"}</td>
                          <td className={`${tbl.td} font-mono text-[12.5px] text-studio-mute`} data-label="Worker" data-blank={!j.workerId || undefined}>{j.workerId ?? "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          )
        )}
      </Body>
    </>
  );
}
