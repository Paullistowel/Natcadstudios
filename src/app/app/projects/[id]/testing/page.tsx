import type { TestCase, TestPlan } from "@prisma/client";
import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { requirementsWhere, testPlansWhere } from "@/lib/workspace/visibility";
import { COMPARATORS, isQuantitative } from "@/lib/workspace/engineering";
import { StatusBadge } from "@/components/ui/status";
import { ApiForm } from "@/components/app/api-form";
import { act, Body, Dl, Empty, fmtDate, Section, Tag, tbl, toDateTimeInput } from "@/components/app/ui";
import { Sheet } from "@/components/app/ui/dialog";
import { Field, fileInputClass, Input, Select, Textarea } from "@/components/ui/field";

export const metadata = { title: "Testing" };

function PlanFields({ p, prefix }: { p?: TestPlan; prefix: string }) {
  return (
    <>
      <Field tone="studio" label="Title" required htmlFor={`${prefix}-t`}>
        <Input tone="studio" id={`${prefix}-t`} name="title" defaultValue={p?.title ?? ""} />
      </Field>
      <Field tone="studio" label="Objective" htmlFor={`${prefix}-o`}>
        <Textarea tone="studio" id={`${prefix}-o`} name="objective" rows={2} defaultValue={p?.objective ?? ""} />
      </Field>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field tone="studio" label="Method" htmlFor={`${prefix}-m`}>
          <Textarea tone="studio" id={`${prefix}-m`} name="method" rows={3} defaultValue={p?.method ?? ""} />
        </Field>
        <Field tone="studio" label="Equipment" htmlFor={`${prefix}-e`}>
          <Textarea tone="studio" id={`${prefix}-e`} name="equipment" rows={3} defaultValue={p?.equipment ?? ""} />
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-6">
        <Field tone="studio" label="Status" htmlFor={`${prefix}-s`}>
          <Select tone="studio" id={`${prefix}-s`} name="status" defaultValue={p?.status ?? "DRAFT"} className="w-44">
            <option value="DRAFT">Draft</option>
            <option value="APPROVED">Approved</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="COMPLETE">Complete</option>
          </Select>
        </Field>
        <label className="flex h-9 items-center gap-3 text-[13.5px]">
          <input type="hidden" name="clientVisible" value="false" />
          <input type="checkbox" name="clientVisible" value="true" defaultChecked={p?.clientVisible ?? false} /> Visible to client
        </label>
      </div>
    </>
  );
}

function CaseFields({ c, prefix, requirements }: { c?: TestCase; prefix: string; requirements: { id: string; code: string; title: string }[] }) {
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field tone="studio" label="Title" required htmlFor={`${prefix}-t`}>
          <Input tone="studio" id={`${prefix}-t`} name="title" defaultValue={c?.title ?? ""} />
        </Field>
        <Field tone="studio" label="Linked requirement" htmlFor={`${prefix}-r`}>
          <Select tone="studio" id={`${prefix}-r`} name="requirementId" defaultValue={c?.requirementId ?? ""}>
            <option value="">None</option>
            {requirements.map((r) => <option key={r.id} value={r.id}>{r.code} {r.title.slice(0, 60)}</option>)}
          </Select>
        </Field>
      </div>
      <Field tone="studio" label="Procedure" required htmlFor={`${prefix}-p`}>
        <Textarea tone="studio" id={`${prefix}-p`} name="procedure" rows={3} defaultValue={c?.procedure ?? ""} />
      </Field>
      <Field tone="studio" label="Acceptance criteria" required htmlFor={`${prefix}-a`}>
        <Textarea tone="studio" id={`${prefix}-a`} name="acceptanceCriteria" rows={2} defaultValue={c?.acceptanceCriteria ?? ""} />
      </Field>
      <fieldset className="grid grid-cols-3 gap-3">
        <legend className="col-span-full mb-3 text-[13px] text-studio-mute">Threshold, optional. Results are then computed.</legend>
        <Field tone="studio" label="Comparator" htmlFor={`${prefix}-c`}>
          <Select tone="studio" id={`${prefix}-c`} name="comparator" defaultValue={c?.comparator ?? ""}>
            <option value="">None</option>
            {COMPARATORS.map((x) => <option key={x} value={x}>{x}</option>)}
          </Select>
        </Field>
        <Field tone="studio" label="Threshold" htmlFor={`${prefix}-th`}>
          <Input tone="studio" id={`${prefix}-th`} name="threshold" inputMode="decimal" defaultValue={c?.threshold ?? ""} />
        </Field>
        <Field tone="studio" label="Unit" htmlFor={`${prefix}-u`}>
          <Input tone="studio" id={`${prefix}-u`} name="unit" defaultValue={c?.unit ?? ""} />
        </Field>
      </fieldset>
    </>
  );
}

export default async function TestingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access, user } = await projectPage(id);
  const [plans, requirements, team] = await Promise.all([
    db.testPlan.findMany({
      where: testPlansWhere(access),
      orderBy: { createdAt: "asc" },
      include: {
        cases: {
          orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
          include: { requirement: { select: { code: true, title: true } }, records: { orderBy: { performedAt: "desc" } } },
        },
      },
    }),
    db.requirement.findMany({ where: { AND: [requirementsWhere(access), { status: { not: "SUPERSEDED" } }] }, orderBy: { code: "asc" }, select: { id: true, code: true, title: true } }),
    access.isTeam ? db.projectMember.findMany({ where: { projectId: id, role: { in: ["LEAD", "ENGINEER"] } }, select: { user: { select: { id: true, name: true } } } }) : Promise.resolve([]),
  ]);
  const people = new Map<string, string>([[user.id, user.name], ...team.map((t) => [t.user.id, t.user.name] as [string, string])]);
  const performerIds = [...new Set(plans.flatMap((p) => p.cases.flatMap((c) => c.records.map((r) => r.performedById))).filter(Boolean) as string[])];
  const performers = new Map((await db.user.findMany({ where: { id: { in: performerIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const base = `/api/projects/${id}/tests`;

  const caseCount = plans.reduce((n, p) => n + p.cases.length, 0);

  return (
    <Body>
      {access.canEdit && (
        <div className="mb-5! flex items-center justify-between gap-4 text-[13.5px] text-studio-mute">
          <span className="tabular-nums">{plans.length} {plans.length === 1 ? "plan" : "plans"}, {caseCount} {caseCount === 1 ? "case" : "cases"}</span>
          <Sheet wide trigger="New plan" variant="action" title="New test plan"><ApiForm action={base} submitLabel="Create plan" resetOnSuccess><PlanFields prefix="np" /></ApiForm></Sheet>
        </div>
      )}
      {plans.length === 0 && <Empty>{access.isTeam ? "No test plans yet." : "Nothing shared yet."}</Empty>}

      {plans.map((plan) => (
        <Section
          key={plan.id}
          title={plan.title}
          aside={
            <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <Tag tone={plan.status === "COMPLETE" ? "ok" : plan.status === "IN_PROGRESS" ? "cyan" : "neutral"}>{plan.status}</Tag>
              {access.isTeam && (plan.clientVisible ? <Tag tone="cyan">Client-visible</Tag> : <Tag tone="warn">Internal</Tag>)}
              {access.canEdit && (
                <>
                  <Sheet wide trigger="Edit" variant="text" title="Edit test plan" triggerLabel={`Edit plan ${plan.title}`}><ApiForm action={`${base}/${plan.id}`} method="PATCH" submitLabel="Save plan"><PlanFields p={plan} prefix={`p-${plan.id}`} /></ApiForm></Sheet>
                  <Sheet wide trigger="Add case" variant="text" title="Add test case" triggerLabel={`Add a test case to ${plan.title}`}><ApiForm action={`${base}/${plan.id}/cases`} submitLabel="Add test case" resetOnSuccess><CaseFields prefix={`n-${plan.id}`} requirements={requirements} /></ApiForm></Sheet>
                </>
              )}
            </span>
          }
        >
          {(plan.objective || plan.method || plan.equipment) && (
            <dl className="grid gap-x-8 gap-y-3 pb-6 text-[13.5px] md:grid-cols-3">
              {([["Objective", plan.objective], ["Method", plan.method], ["Equipment", plan.equipment]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[12.5px] text-studio-mute">{k}</dt><dd className="mt-0.5 whitespace-pre-line">{v}</dd></div>)}
            </dl>
          )}
          {plan.cases.length === 0 ? (
            <Empty>No test cases.</Empty>
          ) : (
            <ul>
              {plan.cases.map((c) => {
                const latest = c.records[0];
                const quant = isQuantitative(c);
                return (
                  <li key={c.id} id={c.code} className="scroll-mt-24 border-t border-studio-line py-5">
                    <div className="grid items-start gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1fr)_9rem_9rem_8rem_auto]">
                      <div className="min-w-0">
                        <p className="font-medium">{c.title}</p>
                        <p className="mt-0.5 font-mono text-[12.5px] text-studio-mute">{c.code}{c.requirement && `, ${c.requirement.code}`}</p>
                      </div>
                      <p className="max-md:flex max-md:justify-between"><span className="block text-[12.5px] text-studio-mute">Limit</span><span className="font-mono text-[13px]">{quant ? `${c.comparator} ${c.threshold} ${c.unit ?? ""}` : "Qualitative"}</span></p>
                      <p className="max-md:flex max-md:justify-between"><span className="block text-[12.5px] text-studio-mute">Measured</span><span className="font-mono text-[13px]">{latest?.measuredValue != null ? `${latest.measuredValue} ${latest.unit ?? ""}` : "—"}</span></p>
                      <p>{latest ? <StatusBadge status={latest.result} /> : <StatusBadge status="NOT_EVALUATED" label="No record" />}</p>
                      {access.canEdit && (
                        <Sheet trigger="Record result" title="Record result" description={`${c.code} ${c.title}`} triggerLabel={`Record a result for ${c.code}`}>
                          <ApiForm action={`${base}/${plan.id}/cases/${c.id}/records`} submitLabel="Record result" resetOnSuccess>
                            <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                              <Field tone="studio" label="Measured value" htmlFor={`m-${c.id}`}><Input tone="studio" id={`m-${c.id}`} name="measuredValue" inputMode="decimal" /></Field>
                              <Field tone="studio" label="Unit" htmlFor={`mu-${c.id}`}><Input tone="studio" id={`mu-${c.id}`} name="unit" defaultValue={c.unit ?? ""} /></Field>
                            </div>
                            <Field tone="studio" label="Result" hint={quant ? undefined : "No threshold: choose the result"} htmlFor={`rs-${c.id}`}>
                              <Select tone="studio" id={`rs-${c.id}`} name="result" defaultValue={quant ? "AUTO" : "NOT_EVALUATED"}>
                                {quant && <option value="AUTO">Computed from threshold</option>}
                                <option value="PASSED">Passed{quant ? " (override)" : ""}</option>
                                <option value="FAILED">Failed{quant ? " (override)" : ""}</option>
                                <option value="WARNING">Warning{quant ? " (override)" : ""}</option>
                                <option value="NOT_EVALUATED">Not evaluated</option>
                              </Select>
                            </Field>
                            {quant && <Field tone="studio" label="Override justification" hint="Required when overriding" htmlFor={`on-${c.id}`}><Input tone="studio" id={`on-${c.id}`} name="overrideNote" /></Field>}
                            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                              <Field tone="studio" label="Performed at (UTC)" htmlFor={`pa-${c.id}`}><Input tone="studio" id={`pa-${c.id}`} name="performedAt" type="datetime-local" defaultValue={toDateTimeInput(new Date())} /></Field>
                              <Field tone="studio" label="Performed by" htmlFor={`pb-${c.id}`}>
                                <Select tone="studio" id={`pb-${c.id}`} name="performedById" defaultValue={user.id}>{[...people].map(([pid, name]) => <option key={pid} value={pid}>{name}</option>)}</Select>
                              </Field>
                            </div>
                            <Field tone="studio" label="Conditions" htmlFor={`co-${c.id}`}><Textarea tone="studio" id={`co-${c.id}`} name="conditions" rows={2} /></Field>
                            <Field tone="studio" label="Notes" htmlFor={`no-${c.id}`}><Textarea tone="studio" id={`no-${c.id}`} name="notes" rows={2} /></Field>
                            <Field tone="studio" label="Evidence" hint="PDF, image, CSV, ZIP or MP4, up to 100 MB" htmlFor={`ev-${c.id}`}><input id={`ev-${c.id}`} name="evidence" type="file" className={fileInputClass} /></Field>
                          </ApiForm>
                        </Sheet>
                      )}
                    </div>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[13px] text-studio-mute max-md:min-h-11">Procedure and records ({c.records.length})</summary>
                      <div className="space-y-6 pt-4">
                        <Dl items={[["Procedure", c.procedure], ["Acceptance", c.acceptanceCriteria], ...(c.requirement ? ([["Requirement", `${c.requirement.code} ${c.requirement.title}`]] as [string, string][]) : [])]} />
                        {c.records.length > 0 && (
                          <div className={tbl.wrap}>
                            <table className={tbl.stack}>
                              <thead><tr><th className={tbl.th}>Performed</th><th className={tbl.th}>By</th><th className={`${tbl.th} text-right`}>Measured</th><th className={tbl.th}>Result</th><th className={tbl.th}>Notes</th><th className={tbl.th}>Evidence</th></tr></thead>
                              <tbody>
                                {c.records.map((r) => (
                                  <tr key={r.id}>
                                    <td className={`${tbl.td} whitespace-nowrap`}>{fmtDate(r.performedAt, true)}</td>
                                    <td className={tbl.td} data-label="By">{r.performedById ? performers.get(r.performedById) ?? "Former user" : "—"}</td>
                                    <td className={`${tbl.td} ${tbl.num} max-md:text-left!`} data-label="Measured">{r.measuredValue !== null ? `${r.measuredValue} ${r.unit ?? ""}` : "—"}</td>
                                    <td className={tbl.td} data-label="Result"><StatusBadge status={r.result} /></td>
                                    <td className={`${tbl.td} max-w-md whitespace-pre-line`} data-full data-label="Notes">{[r.conditions, r.notes].filter(Boolean).join("\n\n") || "—"}</td>
                                    <td className={tbl.td} data-label="Evidence">{r.evidenceFileId ? <a href={`/api/files/${r.evidenceFileId}?download=1`} aria-label={`Download evidence for ${c.code}, ${fmtDate(r.performedAt)}`} className={act}>Download</a> : "None"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {access.canEdit && (
                          <Sheet wide trigger="Edit test case" title={`Edit ${c.code}`} triggerLabel={`Edit test case ${c.code}`}><ApiForm action={`${base}/${plan.id}/cases/${c.id}`} method="PATCH" submitLabel="Save test case"><CaseFields c={c} prefix={`c-${c.id}`} requirements={requirements} /></ApiForm></Sheet>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      ))}
    </Body>
  );
}
