import Link from "next/link";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { ENQUIRY_STATUS_LABEL, industryName } from "@/lib/taxonomy";
import { availableStatusTargets, conversionBlockers } from "@/lib/workspace/enquiry-rules";
import { formatMoney, quotationTotals, readLineItems } from "@/lib/workspace/engineering";
import { ApiButton, ApiForm } from "./api-form";
import { QuotationBuilder } from "./quotation-builder";
import { QuotationDoc } from "./quotation-doc";
import { act, Dl, Empty, ENQUIRY_TONE, Facts, fmtDate, fmtSize, human, PageHeader, Plate, Section, Split, Tag, tbl, toDateInput } from "./ui";
import { Sheet } from "./ui/dialog";
import { Timeline } from "./timeline";
import { Field, Input, Select, Textarea } from "@/components/ui/field";

const FEAS: Record<string, string> = {
  NOT_ASSESSED: "Not assessed",
  FEASIBLE: "Feasible",
  FEASIBLE_WITH_CONDITIONS: "Feasible with conditions",
  NOT_FEASIBLE: "Not feasible",
};

export async function StaffEnquiryView({ id, user }: { id: string; user: SessionUser }) {
  const e = await db.enquiry.findUniqueOrThrow({
    where: { id },
    include: {
      files: { include: { file: true } },
      events: { orderBy: { createdAt: "desc" } },
      consultations: { orderBy: { scheduledAt: "desc" } },
      quotations: { orderBy: { version: "desc" } },
      assignee: { select: { id: true, name: true } },
      project: { select: { id: true, code: true } },
    },
  });
  const staff = await db.user.findMany({ where: { role: { in: ["ADMIN", "ENGINEER"] }, active: true }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } });
  const actorIds = [...new Set(e.events.map((ev) => ev.actorId).filter(Boolean) as string[])];
  const actors = new Map((await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const targets = availableStatusTargets(user.role, e.status, e.quotations);
  const isAdmin = user.role === "ADMIN";
  const blockers = conversionBlockers({ role: user.role, status: e.status, quotations: e.quotations, hasProject: Boolean(e.project) });
  const closed = e.status === "CONVERTED" || e.status === "DECLINED";
  const canRequestInfo = ["UNDER_REVIEW", "INFO_REQUESTED"].includes(e.status);
  const base = `/api/enquiries/${id}`;

  const scope: [string, React.ReactNode][] = [
    ["Modelling required", e.modellingWork],
    ["Simulation and analysis", e.simulationWork],
    ["Testing and validation", e.testingWork],
    ["Materials and conditions", e.materialsConditions],
    ["Expected deliverables", e.deliverables],
    ["Deadline", e.deadline],
    ["Budget range", e.budgetRange],
    ["Notes", e.notes],
  ];
  const origin: [string, React.ReactNode][] = [
    ["Contact", [e.contactName, e.email, e.phone].filter(Boolean).join("\n")],
    ["Organisation", e.organisation],
    ["Industry", industryName(e.industry)],
    ["Discipline", e.discipline],
    ["Category", e.category],
  ];
  const missing = scope.filter(([, v]) => !v).map(([k]) => k);
  const latest = e.quotations[0];

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Enquiries", href: "/app/enquiries" }, { label: e.reference }]} title={e.projectName}>
        <Facts
          className="mt-8"
          items={[
            ["Status", <Tag key="s" tone={ENQUIRY_TONE[e.status]}>{ENQUIRY_STATUS_LABEL[e.status]}</Tag>],
            ["Reference", <span key="r" className="font-mono text-[13px]">{e.reference}</span>],
            ["Received", fmtDate(e.createdAt, true)],
            ["Assigned to", e.assignee?.name ?? "Unassigned"],
          ]}
        />
      </PageHeader>
      <Split
        asideFirst
        aside={
          <>
            <Plate>
              <h2 className="text-[13.5px] text-studio-mute">Decision</h2>
              <p className="mt-1 text-[30px] font-medium leading-none tracking-[-0.045em]">{ENQUIRY_STATUS_LABEL[e.status]}</p>
              <div className="mt-6">
                {targets.length === 0 ? (
                  <p className="text-[13.5px] leading-relaxed text-studio-mute">
                    {e.status === "CONVERTED" ? "No further changes." : "Continue through the quotation, information request or conversion."}
                  </p>
                ) : (
                  <ApiForm action={`${base}/status`} submitLabel="Change status">
                    <Field tone="studio" label="Move to" htmlFor="st-to">
                      <Select tone="studio" id="st-to" name="to">
                        {targets.map((t) => <option key={t} value={t}>{ENQUIRY_STATUS_LABEL[t]}</option>)}
                      </Select>
                    </Field>
                    <Field tone="studio" label="Reason" hint="Client sees this. Required to decline." htmlFor="st-reason">
                      <Textarea tone="studio" id="st-reason" name="reason" rows={2} />
                    </Field>
                  </ApiForm>
                )}
                {!isAdmin && <p className="mt-4 text-[13px] text-studio-mute">Approval, decline and conversion need an administrator.</p>}
              </div>
              {isAdmin && (
                <div className="mt-6 border-t border-studio-line pt-5">
                  <h3 className="text-[15px] font-medium">Convert to project</h3>
                  {e.project ? (
                    <p className="mt-2 text-[13.5px] text-studio-mute">Converted to project <Link href={`/app/projects/${e.project.id}`} className={`${act} font-mono`}>{e.project.code}</Link></p>
                  ) : blockers.length ? (
                    <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-studio-mute">
                      {blockers.map((b) => <li key={b}>{b.replace("APPROVED", "approved").replace("An ACCEPTED", "An accepted")}</li>)}
                    </ul>
                  ) : (
                    <div className="mt-4">
                      <Sheet trigger="Convert" variant="action" title="Convert to project" description="Creates the project, client account, memberships, milestones and draft requirements.">
                        <ApiForm action={`${base}/convert`} submitLabel="Create project" confirm="Create the project, client account and memberships now?">
                          <Field tone="studio" label="Project name" htmlFor="cv-name">
                            <Input tone="studio" id="cv-name" name="name" defaultValue={e.projectName} />
                          </Field>
                          <Field tone="studio" label="Project lead" required htmlFor="cv-lead">
                            <Select tone="studio" id="cv-lead" name="leadId" defaultValue={e.assigneeId ?? ""}>
                              <option value="">Select a lead</option>
                              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </Select>
                          </Field>
                          <fieldset>
                            <legend className="mb-2 text-[13px] font-medium">Engineers</legend>
                            {staff.map((s) => (
                              <label key={s.id} className="flex min-h-10 items-center gap-3 border-t border-studio-line text-[13.5px] last:border-b">
                                <input type="checkbox" name="engineerIds" value={s.id} /> {s.name}
                              </label>
                            ))}
                          </fieldset>
                          <div className="grid grid-cols-2 gap-4">
                            <Field tone="studio" label="Start" htmlFor="cv-start">
                              <Input tone="studio" id="cv-start" name="startDate" type="date" defaultValue={toDateInput(new Date())} />
                            </Field>
                            <Field tone="studio" label="Due" hint="Default: start plus quoted weeks" htmlFor="cv-due">
                              <Input tone="studio" id="cv-due" name="dueDate" type="date" />
                            </Field>
                          </div>
                        </ApiForm>
                      </Sheet>
                    </div>
                  )}
                </div>
              )}
            </Plate>

            <Plate className="space-y-9">
              <Section title="Assignment">
                <ApiForm action={base} method="PATCH" submitLabel="Assign">
                  <Field tone="studio" label="Engineer" htmlFor="as-id">
                    <Select tone="studio" id="as-id" name="assigneeId" defaultValue={e.assigneeId ?? ""}>
                      {isAdmin && <option value="">Unassigned</option>}
                      {staff.filter((s) => isAdmin || s.id === user.id).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role.toLowerCase()})</option>)}
                    </Select>
                  </Field>
                </ApiForm>
              </Section>

              <Section
                title="Feasibility"
                aside={
                  <Sheet trigger="Edit" variant="text" title="Feasibility" triggerLabel="Edit feasibility" description="Internal. Not shown to the client.">
                    <ApiForm action={base} method="PATCH" submitLabel="Save assessment">
                      <Field tone="studio" label="Feasibility" htmlFor="fe">
                        <Select tone="studio" id="fe" name="feasibility" defaultValue={e.feasibility ?? "NOT_ASSESSED"}>
                          {Object.entries(FEAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </Select>
                      </Field>
                      <Field tone="studio" label="Feasibility notes" htmlFor="fe-n">
                        <Textarea tone="studio" id="fe-n" name="feasibilityNotes" rows={5} defaultValue={e.feasibilityNotes ?? ""} />
                      </Field>
                      <Field tone="studio" label="Scope summary and deliverables" hint="Pre-fills new quotations" htmlFor="fe-s">
                        <Textarea tone="studio" id="fe-s" name="scopeSummary" rows={6} defaultValue={e.scopeSummary ?? ""} />
                      </Field>
                    </ApiForm>
                  </Sheet>
                }
              >
                <Dl items={[["Assessment", FEAS[e.feasibility ?? "NOT_ASSESSED"] ?? e.feasibility], ["Notes", e.feasibilityNotes], ["Scope", e.scopeSummary]]} />
              </Section>

              <Section title="Information request">
                {canRequestInfo ? (
                  <Sheet trigger="Request" title="Request information" triggerLabel="Request information" description="Emailed to the client and shown on their timeline.">
                    <ApiForm action={`${base}/info-request`} submitLabel="Send request" resetOnSuccess>
                      <Field tone="studio" label="Information required" required htmlFor="ir-msg">
                        <Textarea tone="studio" id="ir-msg" name="message" rows={7} />
                      </Field>
                    </ApiForm>
                  </Sheet>
                ) : (
                  <p className="text-[13.5px] text-studio-mute">Available during review.</p>
                )}
              </Section>

              <Section title="Internal note">
                <ApiForm action={`${base}/notes`} submitLabel="Add note" submitVariant="studio-ghost" resetOnSuccess>
                  <Field tone="studio" label="Note" hint="Visible to staff only" htmlFor="note-body">
                    <Textarea tone="studio" id="note-body" name="body" rows={3} />
                  </Field>
                </ApiForm>
              </Section>
            </Plate>
          </>
        }
      >
        <Plate className="space-y-12">
          <Section title="Client brief">
            <p className="max-w-[44ch] whitespace-pre-line text-balance pb-4 text-[24px] font-medium leading-[1.2] tracking-[-0.03em] sm:text-[28px]">{e.problem}</p>
            <p className="max-w-prose whitespace-pre-line pb-8 text-[14.5px] leading-relaxed">{e.description}</p>
            <div className="grid gap-x-10 gap-y-8 2xl:grid-cols-2">
              <div>
                <Dl items={scope.filter(([, v]) => v)} />
                {missing.length > 0 && <p className="mt-3 text-[13px] text-studio-mute">Not given: {missing.join(", ").toLowerCase()}</p>}
              </div>
              <Dl items={origin} />
            </div>
          </Section>

          <Section title="Reference files" aside={e.files.length}>
            {e.files.length === 0 ? (
              <Empty>No files supplied.</Empty>
            ) : (
              <ul className="text-[13.5px]">
                {e.files.map(({ file }) => (
                  <li key={file.id} className="flex min-h-11 items-center justify-between gap-4 border-t border-studio-line last:border-b">
                    <span className="min-w-0 truncate font-medium">{file.originalName}</span>
                    <span className="flex shrink-0 items-center gap-6">
                      <span className="tabular-nums text-studio-mute">{fmtSize(file.size)}</span>
                      <a href={`/api/files/${file.id}?download=1`} aria-label={`Download ${file.originalName}`} className={act}>Download</a>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </Plate>

        {e.quotations.map((q) => {
          const items = readLineItems(q.lineItems);
          const t = quotationTotals(items, q.estimatedCostMinor);
          return (
            <Plate key={q.id}>
              <QuotationDoc
                q={q}
                reference={e.reference}
                project={e.projectName}
                client={e.organisation ?? e.contactName}
                internal={
                  <div className="mb-1 grid gap-x-8 gap-y-2 bg-studio-raised px-4 py-3.5 text-[13.5px] sm:grid-cols-[8rem_1fr_1fr]">
                    <span className="font-medium">Internal only</span>
                    <span><span className="text-studio-mute">Cost estimate </span><span className="tabular-nums">{q.estimatedCostMinor !== null ? formatMoney(q.estimatedCostMinor, q.currency) : "Not entered"}</span></span>
                    <span><span className="text-studio-mute">Margin </span><span className="tabular-nums">{t.marginMinor !== null ? `${formatMoney(t.marginMinor, q.currency)}${t.marginPct !== null ? ` (${t.marginPct.toFixed(1)}%)` : ""}` : "Not available"}</span></span>
                  </div>
                }
                footer={
                  closed || (q.status !== "DRAFT" && q.status !== "SENT") ? undefined : q.status === "DRAFT" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {isAdmin && (
                        <ApiButton action={`${base}/quotations/${q.id}/send`} variant="action" confirm={`Send quotation v${q.version} (${formatMoney(q.totalMinor, q.currency)}) to ${e.email}?`}>
                          Authorise and send
                        </ApiButton>
                      )}
                      <Sheet wide trigger="Edit draft" title={`Edit quotation v${q.version}`}>
                        <QuotationBuilder
                          enquiryId={id}
                          initial={{ id: q.id, currency: q.currency, lineItems: items, estimatedCostMinor: q.estimatedCostMinor, timelineWeeks: q.timelineWeeks, scope: q.scope, assumptions: q.assumptions, exclusions: q.exclusions, validUntil: q.validUntil?.toISOString() ?? null }}
                        />
                      </Sheet>
                      {!isAdmin && <p className="ml-2 text-[13px] text-studio-mute">An administrator must send this.</p>}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="mr-2 text-[13px] text-studio-mute">Response received offline</p>
                      <ApiButton action={`${base}/quotations/${q.id}/respond`} body={{ decision: "ACCEPTED", comment: "Recorded by staff" }} confirm="Record that the client accepted this quotation? This does not approve the enquiry.">
                        Record acceptance
                      </ApiButton>
                      <ApiButton action={`${base}/quotations/${q.id}/respond`} body={{ decision: "REJECTED", comment: "Recorded by staff" }} confirm="Record that the client rejected this quotation?">
                        Record rejection
                      </ApiButton>
                    </div>
                  )
                }
              />
            </Plate>
          );
        })}

        <Plate className="space-y-12">
          {(!closed || !latest) && (
            <Section title={latest ? "New quotation version" : "Quotation"}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="max-w-lg text-[13.5px] text-studio-mute">{closed ? "None issued." : latest ? `Starts from v${latest.version}.` : "None prepared."}</p>
                {!closed && (
                  <Sheet wide trigger={latest ? "Prepare new version" : "Prepare quotation"} variant={latest ? "studio-ghost" : "studio"} title={latest ? `Quotation v${latest.version + 1}` : "Quotation v1"} description="Saved as a draft.">
                    <QuotationBuilder
                      enquiryId={id}
                      initial={
                        latest
                          ? { currency: latest.currency, lineItems: readLineItems(latest.lineItems), estimatedCostMinor: latest.estimatedCostMinor, timelineWeeks: latest.timelineWeeks, scope: latest.scope, assumptions: latest.assumptions, exclusions: latest.exclusions, validUntil: null }
                          : { currency: "GBP", lineItems: [], estimatedCostMinor: null, timelineWeeks: null, scope: e.scopeSummary ?? "", assumptions: null, exclusions: null, validUntil: null }
                      }
                    />
                  </Sheet>
                )}
              </div>
            </Section>
          )}

          <Section
            title="Consultations"
            aside={
              !closed && (
                <Sheet trigger="Schedule" title="Schedule consultation" triggerLabel="Schedule a consultation">
                  <ApiForm action={`${base}/consultations`} submitLabel="Schedule and notify client" resetOnSuccess>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field tone="studio" label="Date and time (UTC)" required htmlFor="c-at" className="sm:col-span-2">
                        <Input tone="studio" id="c-at" name="scheduledAt" type="datetime-local" required />
                      </Field>
                      <Field tone="studio" label="Minutes" htmlFor="c-dur">
                        <Input tone="studio" id="c-dur" name="durationMin" type="number" min={10} max={480} defaultValue={45} />
                      </Field>
                    </div>
                    <Field tone="studio" label="Mode" htmlFor="c-mode">
                      <Select tone="studio" id="c-mode" name="mode" defaultValue="VIDEO">
                        <option value="VIDEO">Video call</option>
                        <option value="PHONE">Phone</option>
                        <option value="ON_SITE">On site</option>
                      </Select>
                    </Field>
                    <Field tone="studio" label="Link or location" htmlFor="c-loc">
                      <Input tone="studio" id="c-loc" name="location" />
                    </Field>
                    <Field tone="studio" label="Agenda" hint="Shared with the client" htmlFor="c-agenda">
                      <Textarea tone="studio" id="c-agenda" name="agenda" rows={4} />
                    </Field>
                  </ApiForm>
                </Sheet>
              )
            }
          >
            {e.consultations.length === 0 ? (
              <Empty>None scheduled.</Empty>
            ) : (
              <div className={tbl.wrap}>
                <table className={tbl.stack}>
                  <thead><tr><th className={tbl.th}>Date</th><th className={tbl.th}>Mode</th><th className={tbl.th}>Status</th><th className={tbl.th}>Agenda and outcome</th><th className={tbl.th}><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {e.consultations.map((c) => (
                      <tr key={c.id}>
                        <td className={`${tbl.td} whitespace-nowrap font-medium`}>{fmtDate(c.scheduledAt, true)}</td>
                        <td className={tbl.td} data-label="Mode">{human(c.mode)}, {c.durationMin} min{c.location && <span className="mt-0.5 block break-all text-[12.5px] text-studio-mute">{c.location}</span>}</td>
                        <td className={tbl.td} data-label="Status"><Tag tone={c.status === "COMPLETED" ? "ok" : c.status === "CANCELLED" ? "bad" : "cyan"}>{c.status}</Tag></td>
                        <td className={`${tbl.td} whitespace-pre-line`} data-full data-label="Agenda and outcome">{c.agenda ?? "No agenda"}{c.outcome && <span className="mt-1.5 block">Outcome: {c.outcome}</span>}</td>
                        <td className={`${tbl.td} md:text-right`}>
                          {!closed && (
                            <Sheet trigger="Record outcome" variant="text" title="Consultation outcome" triggerLabel={`Record outcome of consultation on ${fmtDate(c.scheduledAt, true)}`}>
                              <ApiForm action={`${base}/consultations/${c.id}`} method="PATCH" submitLabel="Save outcome">
                                <Field tone="studio" label="Status" htmlFor={`cs-${c.id}`}>
                                  <Select tone="studio" id={`cs-${c.id}`} name="status" defaultValue={c.status}>
                                    <option value="SCHEDULED">Scheduled</option>
                                    <option value="COMPLETED">Completed</option>
                                    <option value="CANCELLED">Cancelled</option>
                                  </Select>
                                </Field>
                                <Field tone="studio" label="Outcome" hint="Internal" htmlFor={`co-${c.id}`}>
                                  <Textarea tone="studio" id={`co-${c.id}`} name="outcome" rows={5} defaultValue={c.outcome ?? ""} />
                                </Field>
                              </ApiForm>
                            </Sheet>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title="Activity" aside={e.events.length}>
            <Timeline events={e.events.map((ev) => ({ ...ev, actor: ev.actorId ? actors.get(ev.actorId) ?? null : null }))} showInternal />
          </Section>
        </Plate>
      </Split>
    </>
  );
}
