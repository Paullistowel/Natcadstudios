import { resultHeadline } from "@/lib/simulation/headline";
import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { reportsWhere } from "@/lib/workspace/visibility";
import { StatusBadge } from "@/components/ui/status";
import { ApiButton, ApiForm } from "@/components/app/api-form";
import { act, Body, Empty, fmtDate, human, SafetyNotice, Section, StageTrack, SubHead, tbl } from "@/components/app/ui";
import { Sheet } from "@/components/app/ui/dialog";
import { Field, Input } from "@/components/ui/field";

export const metadata = { title: "Reports" };

const STAGES = ["DRAFT", "APPROVED", "RELEASED"] as const;

export default async function ReportsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access, user } = await projectPage(id);
  const reports = await db.report.findMany({ where: reportsWhere(access), orderBy: { createdAt: "desc" } });
  const people = new Map(
    (await db.user.findMany({ where: { id: { in: reports.flatMap((r) => [r.createdById, r.approvedById]).filter(Boolean) as string[] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]),
  );
  const [jobs, checks] = access.canEdit
    ? await Promise.all([
        db.simulationJob.findMany({
          where: { status: "SUCCEEDED", study: { projectId: id }, result: { isNot: null } },
          orderBy: { finishedAt: "desc" },
          include: { study: { select: { name: true, type: true, revision: { select: { revision: true, model: { select: { name: true } } } } } }, result: { select: { maxVonMisesMpa: true, maxDisplacementMm: true, metrics: true } } },
        }),
        db.validationCheck.findMany({ where: { projectId: id }, orderBy: { createdAt: "asc" }, include: { requirement: { select: { code: true } } } }),
      ])
    : [[], []];
  const base = `/api/projects/${id}/reports`;

  const generate = access.canEdit && (
    <Sheet
      wide
      trigger="Generate"
      variant="action"
      title="Generate report"
      description="Built from stored results and checks only. Starts as a draft."
    >
      <ApiForm action={base} submitLabel="Generate PDF" pendingLabel="Generating" className="gap-8!">
        <Field tone="studio" label="Report title" required htmlFor="rp-title">
          <Input tone="studio" id="rp-title" name="title" defaultValue="Structural analysis and validation report" />
        </Field>
        <fieldset>
          <legend><SubHead>Simulation jobs</SubHead></legend>
          {jobs.length === 0 ? (
            <p className="text-[13.5px] text-studio-mute">None yet. A validation-only report is possible.</p>
          ) : (
            <ul>
              {jobs.map((j) => {
                const head = resultHeadline(j.study.type, j.result).primary;
                return (
                  <li key={j.id} className="border-t border-studio-line last:border-b">
                    <label className="grid cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)_auto] items-start gap-3 py-3 text-[13.5px]">
                      <input type="checkbox" name="jobIds" value={j.id} className="mt-0.5" />
                      <span className="min-w-0"><span className="block font-medium">{j.study.name}</span><span className="block text-[12.5px] text-studio-mute">{j.study.revision.model.name} rev {j.study.revision.revision}, {fmtDate(j.finishedAt, true)}</span></span>
                      {head && <span className="font-mono text-[12.5px]">{head}</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
        <fieldset>
          <legend><SubHead>Validation checks</SubHead></legend>
          {checks.length === 0 ? (
            <p className="text-[13.5px] text-studio-mute">None yet.</p>
          ) : (
            <ul>
              {checks.map((c) => (
                <li key={c.id} className="border-t border-studio-line last:border-b">
                  <label className="grid cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)_auto] items-start gap-3 py-3 text-[13.5px]">
                    <input type="checkbox" name="checkIds" value={c.id} defaultChecked className="mt-0.5" />
                    <span className="min-w-0"><span className="block font-medium">{c.name}</span><span className="block text-[12.5px] text-studio-mute">{c.requirement && <span className="font-mono">{c.requirement.code}, </span>}{human(c.source).toLowerCase()}</span></span>
                    <StatusBadge status={c.status} />
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
      </ApiForm>
    </Sheet>
  );

  return (
    <Body>
      <Section title="Reports" aside={generate || reports.length || undefined}>
        {reports.length === 0 ? (
          <Empty>{access.isTeam ? "No reports yet." : "Nothing released yet."}</Empty>
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Report</th>
                  <th className={tbl.th}>Type</th>
                  <th className={tbl.th}>Issued</th>
                  {access.isTeam && <th className={tbl.th}>Author</th>}
                  {access.isTeam && <th className={tbl.th}>Approval</th>}
                  <th className={tbl.th}>Stage</th>
                  <th className={tbl.th}><span className="sr-only">File and actions</span></th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => {
                  const src = (r.sources ?? {}) as { jobIds?: string[]; checkIds?: string[] };
                  const nJobs = src.jobIds?.length ?? 0;
                  const nChecks = src.checkIds?.length ?? 0;
                  return (
                    <tr key={r.id}>
                      <td className={tbl.td}>
                        <span className="font-medium">{r.title}</span>
                        {access.isTeam && <span className="mt-0.5 block text-[12.5px] text-studio-mute">{nJobs} {nJobs === 1 ? "job" : "jobs"}, {nChecks} {nChecks === 1 ? "check" : "checks"}</span>}
                      </td>
                      <td className={tbl.td} data-label="Type">{human(r.type)}</td>
                      <td className={tbl.td} data-label="Issued">{fmtDate(r.createdAt)}</td>
                      {access.isTeam && <td className={tbl.td} data-label="Author">{r.createdById ? people.get(r.createdById) ?? "Former user" : "Not recorded"}</td>}
                      {access.isTeam && <td className={tbl.td} data-label="Approval">{r.approvedById ? <>{people.get(r.approvedById)}<span className="mt-0.5 block text-[12.5px] text-studio-mute">{fmtDate(r.approvedAt)}</span></> : <span className="text-studio-mute">Not approved</span>}</td>}
                      <td className={tbl.td} data-label="Stage"><StageTrack stages={STAGES} current={r.status} /></td>
                      <td className={tbl.td}>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:justify-end">
                          {r.fileId ? <a href={`/api/files/${r.fileId}?download=1`} aria-label={`Download PDF of ${r.title}`} className={act}>PDF</a> : <span className="text-[13px] text-studio-mute">No file</span>}
                          {access.canManage && r.status === "DRAFT" && (
                            <ApiButton action={`${base}/${r.id}`} method="PATCH" body={{ action: "approve" }} confirm="Approve this report? You confirm you have reviewed its content.">Approve</ApiButton>
                          )}
                          {access.canManage && r.status === "APPROVED" && (
                            <>
                              <ApiButton variant="text" action={`${base}/${r.id}`} method="PATCH" body={{ action: "reopen" }}>Return to draft</ApiButton>
                              <ApiButton action={`${base}/${r.id}`} method="PATCH" body={{ action: "release" }} confirm="Release this report to the client? The client is notified.">Release</ApiButton>
                            </>
                          )}
                          {access.canManage && r.status === "RELEASED" && (
                            <ApiButton variant="text" action={`${base}/${r.id}`} method="PATCH" body={{ action: "unrelease" }} confirm="Withdraw this report from the client?">Withdraw</ApiButton>
                          )}
                        </div>
                        {access.canManage && r.status === "DRAFT" && r.createdById === user.id && <p className="mt-1.5 max-w-60 text-[12.5px] text-studio-mute md:ml-auto md:text-right">Needs approval by someone other than the author.</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      <SafetyNotice />
    </Body>
  );
}
