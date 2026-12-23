import Link from "next/link";
import { db } from "@/lib/db";
import { requireUserPage, type SessionUser } from "@/lib/auth/session";
import { enquiriesWhere, visibleProjectsWhere } from "@/lib/auth/permissions";
import { ENQUIRY_STATUS_LABEL, PROJECT_STATUS_LABEL } from "@/lib/taxonomy";
import { clientEnquiriesWhere, staffJobsWhere, teamProjectsWhere } from "@/lib/workspace/visibility";
import { formatMoney } from "@/lib/workspace/engineering";
import { quotationResponseBlocker } from "@/lib/workspace/enquiry-rules";
import { StatusBadge } from "@/components/ui/status";
import { act, Empty, ENQUIRY_TONE, fmtDate, human, MilestoneTrack, Plate, Progress, PROJECT_TONE, recordLink, Section, Split, Tag, tbl, type TagTone } from "@/components/app/ui";
import { Hero } from "@/components/app/hero";
import { EmptyState } from "@/components/app/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Dashboard" };

const ACTIVE = ["PLANNING", "ACTIVE", "IN_REVIEW", "ON_HOLD"] as const;
const DAY = 86400_000;

export default async function Dashboard() {
  const user = await requireUserPage();
  return user.role === "CLIENT" ? <ClientDashboard user={user} /> : <StaffDashboard user={user} />;
}

type QueueItem = { key: string; code: string; title: string; href: string; state: string; tone: TagTone; note: string; owner: string; date: Date | null };

/** What the team does next at each enquiry stage. */
const NEXT_STEP: Record<string, string> = {
  NEW: "Assign",
  UNDER_REVIEW: "Assess and quote",
  CONSULTATION: "Hold consultation",
  AWAITING_APPROVAL: "Approve or decline",
  APPROVED: "Convert to project",
  INFO_REQUESTED: "Client to reply",
  QUOTATION_SENT: "Client to respond",
};

function QueueTable({ title, items, total, dateLabel }: { title: string; items: QueueItem[]; total: number; dateLabel: string }) {
  if (items.length === 0) return null;
  return (
    <Section title={title} aside={<span className="tabular-nums">{items.length < total ? `${items.length} of ${total}` : total}</span>}>
      <div className={tbl.wrap}>
        <table className={`${tbl.stack} table-fixed`}>
          <colgroup>
            <col className="w-[46%]" /><col className="w-[22%]" /><col className="w-[17%]" /><col className="w-[15%]" />
          </colgroup>
          <thead className="sr-only">
            <tr><th>Record</th><th>State</th><th>Owner</th><th>{dateLabel}</th></tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.key}>
                <td className={tbl.td}>
                  <Link href={i.href} className={recordLink}>{i.title}</Link>
                  <span className="mt-0.5 block font-mono text-[12.5px] text-studio-mute">{i.code}</span>
                </td>
                <td className={tbl.td} data-label="State">
                  <Tag tone={i.tone}>{i.state}</Tag>
                  <span className="mt-0.5 block text-[12.5px] text-studio-mute">{i.note}</span>
                </td>
                <td className={tbl.td} data-label="Owner">{i.owner}</td>
                <td className={`${tbl.td} md:text-right`} data-label={dateLabel}>{fmtDate(i.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

async function StaffDashboard({ user }: { user: SessionUser }) {
  const ours = user.role === "ADMIN" ? ["NEW", "UNDER_REVIEW", "CONSULTATION", "AWAITING_APPROVAL", "APPROVED"] : ["NEW", "UNDER_REVIEW", "CONSULTATION"];
  const theirs = ["INFO_REQUESTED", "QUOTATION_SENT"];
  const now = new Date();
  const in14 = new Date(now.getTime() + 14 * DAY);
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const team = teamProjectsWhere(user);
  const enq = (statuses: string[]) => ({ AND: [enquiriesWhere(user), { status: { in: statuses as never } }] });
  const failedJobsWhere = { AND: [staffJobsWhere(user), { status: "FAILED" as const, finishedAt: { gte: weekAgo } }] };
  const liveJobsWhere = { AND: [staffJobsWhere(user), { status: { in: ["QUEUED" as const, "RUNNING" as const] } }] };
  const failedChecksWhere = { status: "FAILED" as const, project: team };
  const openMilestones = { status: { not: "COMPLETE" }, project: { AND: [team, { status: { in: [...ACTIVE] } }] } };
  const overdueWhere = { ...openMilestones, dueDate: { lt: now } };
  const soonWhere = { ...openMilestones, dueDate: { gte: now, lte: in14 } };
  const enqSelect = { id: true, reference: true, projectName: true, status: true, updatedAt: true, assignee: { select: { name: true } } } as const;
  const msInclude = { project: { select: { id: true, code: true, members: { where: { role: "LEAD" as const }, select: { user: { select: { name: true } } } } } } };
  const jobInclude = { study: { select: { name: true, projectId: true, project: { select: { code: true } }, revision: { select: { model: { select: { slug: true } } } } } } };

  const [enquiries, waiting, projects, liveJobs, failedJobs, checks, overdue, soon] = await Promise.all([
    db.enquiry.findMany({ where: enq(ours), orderBy: { updatedAt: "asc" }, take: 12, select: enqSelect }),
    db.enquiry.findMany({ where: enq(theirs), orderBy: { updatedAt: "asc" }, take: 8, select: enqSelect }),
    db.project.findMany({
      where: { AND: [team, { status: { in: [...ACTIVE] } }] },
      orderBy: { dueDate: { sort: "asc", nulls: "last" } },
      take: 12,
      include: { milestones: { select: { title: true, status: true, dueDate: true }, orderBy: [{ sortOrder: "asc" }, { dueDate: "asc" }] } },
    }),
    db.simulationJob.findMany({ where: liveJobsWhere, orderBy: { queuedAt: "asc" }, take: 6, include: jobInclude }),
    db.simulationJob.findMany({ where: failedJobsWhere, orderBy: { finishedAt: "desc" }, take: 8, include: jobInclude }),
    db.validationCheck.findMany({ where: failedChecksWhere, orderBy: { updatedAt: "desc" }, take: 12, include: { project: { select: { id: true, code: true } }, requirement: { select: { code: true } } } }),
    db.milestone.findMany({ where: overdueWhere, orderBy: { dueDate: "asc" }, take: 12, include: msInclude }),
    db.milestone.findMany({ where: soonWhere, orderBy: { dueDate: "asc" }, take: 12, include: msInclude }),
  ]);
  // Totals are exact; the lists above are capped.
  const [nEnq, nWaiting, nProjects, nLive, nFailedJobs, nFailedChecks, nNotEvaluated, nOverdue, nSoon] = await Promise.all([
    db.enquiry.count({ where: enq(ours) }),
    db.enquiry.count({ where: enq(theirs) }),
    db.project.count({ where: { AND: [team, { status: { in: [...ACTIVE] } }] } }),
    db.simulationJob.count({ where: liveJobsWhere }),
    db.simulationJob.count({ where: failedJobsWhere }),
    db.validationCheck.count({ where: failedChecksWhere }),
    db.validationCheck.count({ where: { status: "NOT_EVALUATED", project: team } }),
    db.milestone.count({ where: overdueWhere }),
    db.milestone.count({ where: soonWhere }),
  ]);
  const action = nEnq + nFailedJobs + nFailedChecks + nOverdue;

  const enquiryItem = (e: (typeof enquiries)[number]): QueueItem => ({
    key: e.id, code: e.reference, title: e.projectName, href: `/app/enquiries/${e.id}`, state: ENQUIRY_STATUS_LABEL[e.status], tone: ENQUIRY_TONE[e.status], note: NEXT_STEP[e.status] ?? "", owner: e.assignee?.name ?? "Unassigned", date: e.updatedAt,
  });
  const milestoneItem = (late: boolean) => (m: (typeof overdue)[number]): QueueItem => ({
    key: m.id, code: m.project.code, title: m.title, href: `/app/projects/${m.project.id}#milestones`, state: late ? "Overdue" : human(m.status), tone: late || m.status === "BLOCKED" ? "bad" : "neutral",
    note: late && m.dueDate ? `${Math.max(1, Math.floor((now.getTime() - m.dueDate.getTime()) / DAY))} days late` : "Milestone", owner: m.project.members.map((x) => x.user.name).join(", ") || "No lead", date: m.dueDate,
  });
  const failures: QueueItem[] = [
    ...checks.map((c): QueueItem => ({ key: c.id, code: [c.project.code, c.requirement?.code].filter(Boolean).join(" / "), title: c.name, href: `/app/projects/${c.project.id}/validation?status=FAILED`, state: "Check failed", tone: "bad", note: c.correctiveAction ? "Corrective action recorded" : "No corrective action", owner: "Project team", date: c.updatedAt })),
    ...failedJobs.map((j): QueueItem => ({ key: j.id, code: [j.study.project?.code ?? "Library", j.id.slice(0, 10)].join(" / "), title: j.study.name, href: j.study.projectId ? `/app/projects/${j.study.projectId}/simulation` : "/app/jobs?status=FAILED", state: "Job failed", tone: "bad", note: (j.error ?? "No error recorded").slice(0, 70), owner: "Engine worker", date: j.finishedAt })),
  ];

  return (
    <>
      <Hero
        backdrop={{ still: "exploded-wide" }}
        crumbs={[{ label: "Workspace", href: "/app" }, { label: "Dashboard" }]}
        title={action === 0 ? "Nothing needs action" : `${action} ${action === 1 ? "item needs" : "items need"} action`}
        figures={[
          { label: "Enquiries to action", value: <Link href="/app/enquiries" className="hover:text-studio-cyan">{nEnq}</Link> },
          { label: "Active projects", value: <Link href="/app/projects" className="hover:text-studio-cyan">{nProjects}</Link> },
          { label: "Jobs running", value: <Link href="/app/jobs" className="hover:text-studio-cyan">{nLive}</Link> },
          { label: "Checks failed", value: <Link href="/app/validation" className="hover:text-studio-cyan">{nFailedChecks}</Link>, tone: nFailedChecks ? "bad" : undefined },
          { label: "Not evaluated", value: <Link href="/app/validation" className="hover:text-studio-cyan">{nNotEvaluated}</Link>, tone: nNotEvaluated ? "warn" : undefined },
        ]}
      />
      <div className="relative space-y-2 px-2 pb-2 lg:space-y-3 lg:px-0 lg:pb-3">
        {liveJobs.length > 0 && (
              <Plate>
                <Section title="Running now" aside={<Link href="/app/jobs" className={act}>All jobs</Link>}>
                  <ul className="grid gap-x-10 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
                    {liveJobs.map((j) => (
                      <li key={j.id}>
                        <div className="flex items-baseline justify-between gap-3 text-[13.5px]"><span className="truncate font-medium">{j.study.name}</span><StatusBadge status={j.status} /></div>
                        <p className="mb-2 mt-0.5 font-mono text-[12.5px] text-studio-mute">{j.study.project?.code ?? "Library"} / {j.stage ?? "waiting for a worker"}</p>
                        <Progress percent={j.progress * 100} label={`${j.study.name} progress`} />
                      </li>
                    ))}
                  </ul>
                </Section>
              </Plate>
            )}
        <Plate className="space-y-12">
          {action === 0 && nWaiting === 0 && nSoon === 0 && <Empty>Queue clear.</Empty>}
          <QueueTable title="Overdue" items={overdue.map(milestoneItem(true))} total={nOverdue} dateLabel="Due" />
          <QueueTable title="Failures" items={failures} total={nFailedChecks + nFailedJobs} dateLabel="Recorded" />
          <QueueTable title="Enquiries to action" items={enquiries.map(enquiryItem)} total={nEnq} dateLabel="Last activity" />
          <QueueTable title="Due within 14 days" items={soon.map(milestoneItem(false))} total={nSoon} dateLabel="Due" />
          <QueueTable title="Waiting on client" items={waiting.map(enquiryItem)} total={nWaiting} dateLabel="Last activity" />
          <Section title="Active projects" aside={<Link href="/app/projects" className={act}>All projects</Link>}>
            {projects.length === 0 ? (
              <Empty>No active projects.</Empty>
            ) : (
              <div className={tbl.wrap}>
                <table className={tbl.stack}>
                  <thead><tr><th className={tbl.th}>Project</th><th className={tbl.th}>Status</th><th className={tbl.th}>Milestones</th><th className={tbl.th}>Next milestone</th><th className={`${tbl.th} md:text-right`}>Due</th></tr></thead>
                  <tbody>
                    {projects.map((p) => {
                      const next = p.milestones.find((m) => m.status !== "COMPLETE");
                      return (
                        <tr key={p.id}>
                          <td className={tbl.td}><Link href={`/app/projects/${p.id}`} className={recordLink}>{p.name}</Link><span className="mt-0.5 block font-mono text-[12.5px] text-studio-mute">{p.code}</span></td>
                          <td className={tbl.td} data-label="Status"><Tag tone={PROJECT_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Tag></td>
                          <td className={tbl.td} data-label="Milestones"><MilestoneTrack statuses={p.milestones.map((m) => m.status)} className="md:mt-1" /></td>
                          <td className={tbl.td} data-label="Next milestone">{next?.title ?? "All complete"}</td>
                          <td className={`${tbl.td} whitespace-nowrap md:text-right`} data-label="Due">{fmtDate(p.dueDate)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </Plate>
      </div>
    </>
  );
}

async function ClientDashboard({ user }: { user: SessionUser }) {
  const projects = await db.project.findMany({
    where: visibleProjectsWhere(user),
    orderBy: { createdAt: "desc" },
    include: { milestones: { select: { title: true, status: true, dueDate: true }, orderBy: [{ sortOrder: "asc" }, { dueDate: "asc" }] } },
  });
  const ids = projects.map((p) => p.id);
  const open = { AND: [clientEnquiriesWhere(user), { status: { notIn: ["CONVERTED" as const, "DECLINED" as const] } }] };
  const [updates, deliverables, reports, enquiries, quotes, info, nReports, nDeliverables, nOpen] = await Promise.all([
    db.projectUpdate.findMany({ where: { projectId: { in: ids }, internal: false }, orderBy: { createdAt: "desc" }, take: 6, include: { project: { select: { id: true, code: true } } } }),
    db.deliverable.findMany({ where: { projectId: { in: ids }, released: true }, orderBy: { releasedAt: "desc" }, take: 8, include: { project: { select: { code: true } } } }),
    db.report.findMany({ where: { projectId: { in: ids }, status: "RELEASED" }, orderBy: { createdAt: "desc" }, take: 8, include: { project: { select: { code: true } } } }),
    db.enquiry.findMany({ where: open, orderBy: { updatedAt: "desc" }, take: 8, select: { id: true, reference: true, projectName: true, status: true, updatedAt: true } }),
    db.quotation.findMany({ where: { status: "SENT", enquiry: open }, orderBy: { sentAt: "asc" }, select: { id: true, status: true, version: true, totalMinor: true, currency: true, validUntil: true, enquiry: { select: { id: true, reference: true, projectName: true } } } }),
    db.enquiry.findMany({ where: { AND: [open, { status: "INFO_REQUESTED" }] }, select: { id: true, reference: true, projectName: true, updatedAt: true } }),
    db.report.count({ where: { projectId: { in: ids }, status: "RELEASED" } }),
    db.deliverable.count({ where: { projectId: { in: ids }, released: true } }),
    db.enquiry.count({ where: open }),
  ]);
  const awaiting = [
    ...quotes.filter((q) => !quotationResponseBlocker(q)).map((q) => ({ key: q.id, href: `/app/enquiries/${q.enquiry.id}`, code: q.enquiry.reference, title: q.enquiry.projectName, ask: `Accept or decline quotation v${q.version}, ${formatMoney(q.totalMinor, q.currency)}`, by: q.validUntil ? `Valid until ${fmtDate(q.validUntil)}` : "" })),
    ...info.map((e) => ({ key: e.id, href: `/app/enquiries/${e.id}`, code: e.reference, title: e.projectName, ask: "Reply to the information request", by: `Requested ${fmtDate(e.updatedAt)}` })),
  ];
  const released = [
    ...reports.map((r) => ({ id: r.id, title: r.title, kind: "Report", code: r.project.code, date: r.approvedAt ?? r.createdAt, fileId: r.fileId })),
    ...deliverables.map((d) => ({ id: d.id, title: d.title, kind: human(d.kind), code: d.project.code, date: d.releasedAt, fileId: d.fileId as string | null })),
  ].sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));

  return (
    <>
      <Hero
        backdrop={{ still: "helipad-side" }}
        crumbs={[{ label: "Workspace", href: "/app" }, { label: "Dashboard" }]}
        title={awaiting.length ? `${awaiting.length} ${awaiting.length === 1 ? "item needs" : "items need"} your response` : "Your projects"}
        actions={<ButtonLink href="/commission" variant="action" size="sm">New enquiry</ButtonLink>}
        figures={[
          { label: "Projects", value: projects.length },
          { label: "Documents released", value: nReports + nDeliverables },
          { label: "Open enquiries", value: nOpen },
        ]}
      />
      <Split
        aside={
          <Plate>
            <Section title="Project updates">
              {updates.length === 0 ? (
                <Empty>No updates yet.</Empty>
              ) : (
                <ol>
                  {updates.map((u) => (
                    <li key={u.id} className="border-t border-studio-line py-3 last:border-b">
                      <Link href={`/app/projects/${u.project.id}#updates`} className={`${recordLink} text-[13.5px]`}>{u.title}</Link>
                      <p className="mt-0.5 line-clamp-2 text-[13px] text-studio-mute">{u.body}</p>
                      <p className="mt-1 text-[12.5px] text-studio-mute"><span className="font-mono">{u.project.code}</span>, {fmtDate(u.createdAt)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </Section>
          </Plate>
        }
      >
        {awaiting.length > 0 && (
          <Plate as="section" aria-label="Needs your response">
            <ul>
              {awaiting.map((a) => (
                <li key={a.key} className="flex flex-wrap items-center justify-between gap-4 border-t border-studio-line py-4 first:border-0 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-[20px] font-medium leading-tight tracking-[-0.03em]">{a.ask}</p>
                    <p className="mt-1.5 text-[13.5px] text-studio-mute">{a.title}, <span className="font-mono text-[12.5px]">{a.code}</span>{a.by && `. ${a.by}`}</p>
                  </div>
                  <ButtonLink href={a.href} variant="studio" size="sm">Open</ButtonLink>
                </li>
              ))}
            </ul>
          </Plate>
        )}
        <Plate className="space-y-12">
          {projects.length === 0 ? (
            <EmptyState image="gearset-top" title="No projects yet" action={<ButtonLink href="/commission" variant="studio-ghost" size="sm">New enquiry</ButtonLink>}>
              A project opens once an enquiry is commissioned.
            </EmptyState>
          ) : (
            <Section title="Projects" aside={<Link href="/app/projects" className={act}>All projects</Link>}>
              <div className={tbl.wrap}>
                <table className={tbl.stack}>
                  <thead><tr><th className={tbl.th}>Project</th><th className={tbl.th}>Status</th><th className={tbl.th}>Milestones</th><th className={tbl.th}>Next milestone</th><th className={`${tbl.th} md:text-right`}>Due</th></tr></thead>
                  <tbody>
                    {projects.map((p) => (
                      <tr key={p.id}>
                        <td className={tbl.td}><Link href={`/app/projects/${p.id}`} className={recordLink}>{p.name}</Link><span className="mt-0.5 block font-mono text-[12.5px] text-studio-mute">{p.code}</span></td>
                        <td className={tbl.td} data-label="Status"><Tag tone={PROJECT_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Tag></td>
                        <td className={tbl.td} data-label="Milestones"><MilestoneTrack statuses={p.milestones.map((m) => m.status)} className="md:mt-1" /></td>
                        <td className={tbl.td} data-label="Next milestone">{p.milestones.find((m) => m.status !== "COMPLETE")?.title ?? "All complete"}</td>
                        <td className={`${tbl.td} whitespace-nowrap md:text-right`} data-label="Due">{fmtDate(p.dueDate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          )}
          <Section title="Released documents">
            {released.length === 0 ? (
              <Empty>Nothing released yet.</Empty>
            ) : (
              <div className={tbl.wrap}>
                <table className={tbl.stack}>
                  <thead><tr><th className={tbl.th}>Document</th><th className={tbl.th}>Type</th><th className={tbl.th}>Project</th><th className={tbl.th}>Date</th><th className={tbl.th}><span className="sr-only">File</span></th></tr></thead>
                  <tbody>
                    {released.map((r) => (
                      <tr key={r.id}>
                        <td className={`${tbl.td} font-medium`}>{r.title}</td>
                        <td className={tbl.td} data-label="Type">{r.kind}</td>
                        <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Project">{r.code}</td>
                        <td className={tbl.td} data-label="Date">{fmtDate(r.date)}</td>
                        <td className={`${tbl.td} md:text-right`}>{r.fileId && <a href={`/api/files/${r.fileId}?download=1`} aria-label={`Download ${r.title}`} className={act}>Download</a>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
          <Section title="Open enquiries" aside={<Link href="/app/enquiries" className={act}>All enquiries</Link>}>
            {enquiries.length === 0 ? (
              <Empty>No open enquiries.</Empty>
            ) : (
              <div className={tbl.wrap}>
                <table className={tbl.stack}>
                  <thead><tr><th className={tbl.th}>Enquiry</th><th className={tbl.th}>Status</th><th className={`${tbl.th} md:text-right`}>Last activity</th></tr></thead>
                  <tbody>
                    {enquiries.map((e) => (
                      <tr key={e.id}>
                        <td className={tbl.td}><Link href={`/app/enquiries/${e.id}`} className={recordLink}>{e.projectName}</Link><span className="mt-0.5 block font-mono text-[12.5px] text-studio-mute">{e.reference}</span></td>
                        <td className={tbl.td} data-label="Status"><Tag tone={ENQUIRY_TONE[e.status]}>{ENQUIRY_STATUS_LABEL[e.status]}</Tag></td>
                        <td className={`${tbl.td} md:text-right`} data-label="Last activity">{fmtDate(e.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </Plate>
      </Split>
    </>
  );
}
