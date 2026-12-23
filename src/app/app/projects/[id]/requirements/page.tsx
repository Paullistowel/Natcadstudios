import type { Requirement } from "@prisma/client";
import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { requirementsWhere } from "@/lib/workspace/visibility";
import { COMPARATORS } from "@/lib/workspace/engineering";
import { ApiButton, ApiForm } from "@/components/app/api-form";
import { Body, Empty, fmtDate, human, Section, SubHead, Tag, tbl } from "@/components/app/ui";
import { Sheet } from "@/components/app/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";

export const metadata = { title: "Requirements" };

const CATEGORIES = ["PERFORMANCE", "GEOMETRY", "MATERIAL", "INTERFACE", "REGULATORY", "MANUFACTURING", "OTHER"];

function RequirementFields({ r, prefix }: { r?: Requirement; prefix: string }) {
  return (
    <>
      <Field tone="studio" label="Title" required htmlFor={`${prefix}-title`}>
        <Input tone="studio" id={`${prefix}-title`} name="title" defaultValue={r?.title ?? ""} />
      </Field>
      <Field tone="studio" label="Description" htmlFor={`${prefix}-desc`}>
        <Textarea tone="studio" id={`${prefix}-desc`} name="description" rows={3} defaultValue={r?.description ?? ""} />
      </Field>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field tone="studio" label="Category" htmlFor={`${prefix}-cat`}>
          <Select tone="studio" id={`${prefix}-cat`} name="category" defaultValue={r?.category ?? "PERFORMANCE"}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{human(c)}</option>)}
          </Select>
        </Field>
        <Field tone="studio" label="Priority" htmlFor={`${prefix}-pri`}>
          <Select tone="studio" id={`${prefix}-pri`} name="priority" defaultValue={r?.priority ?? "MUST"}>
            <option value="MUST">Must</option>
            <option value="SHOULD">Should</option>
            <option value="COULD">Could</option>
          </Select>
        </Field>
        <Field tone="studio" label="Status" htmlFor={`${prefix}-st`}>
          <Select tone="studio" id={`${prefix}-st`} name="status" defaultValue={r?.status ?? "DRAFT"}>
            <option value="DRAFT">Draft</option>
            <option value="ACTIVE">Active</option>
            <option value="SUPERSEDED">Superseded</option>
          </Select>
        </Field>
      </div>
      <fieldset className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <legend className="col-span-full mb-3 text-[13px] text-studio-mute">Criterion, optional. Example: max_von_mises_mpa &lt;= 180 MPa</legend>
        <Field tone="studio" label="Metric" htmlFor={`${prefix}-metric`}>
          <Input tone="studio" id={`${prefix}-metric`} name="metric" list="req-metrics" defaultValue={r?.metric ?? ""} />
        </Field>
        <Field tone="studio" label="Comparator" htmlFor={`${prefix}-cmp`}>
          <Select tone="studio" id={`${prefix}-cmp`} name="comparator" defaultValue={r?.comparator ?? ""}>
            <option value="">None</option>
            {COMPARATORS.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <Field tone="studio" label="Threshold" htmlFor={`${prefix}-thr`}>
          <Input tone="studio" id={`${prefix}-thr`} name="threshold" inputMode="decimal" defaultValue={r?.threshold ?? ""} />
        </Field>
        <Field tone="studio" label="Unit" htmlFor={`${prefix}-unit`}>
          <Input tone="studio" id={`${prefix}-unit`} name="unit" defaultValue={r?.unit ?? ""} />
        </Field>
      </fieldset>
      <Field tone="studio" label="Acceptance criteria" htmlFor={`${prefix}-acc`}>
        <Textarea tone="studio" id={`${prefix}-acc`} name="acceptanceCriteria" rows={2} defaultValue={r?.acceptanceCriteria ?? ""} />
      </Field>
    </>
  );
}

type HistoryMeta = { revision?: number; fromRevision?: number; previous?: Record<string, unknown>; next?: Record<string, unknown>; code?: string };

export default async function RequirementsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access } = await projectPage(id);
  const reqs = await db.requirement.findMany({ where: requirementsWhere(access), orderBy: { code: "asc" } });
  const history = access.isTeam
    ? await db.auditLog.findMany({ where: { entityType: "requirement", entityId: { in: reqs.map((r) => r.id) } }, orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } } })
    : [];
  const base = `/api/projects/${id}/requirements`;
  const drafts = reqs.filter((r) => r.status === "DRAFT").length;

  return (
    <Body>
      <datalist id="req-metrics">
        <option value="max_von_mises_mpa" />
        <option value="max_displacement_mm" />
        <option value="min_safety_factor" />
        <option value="mass_kg" />
      </datalist>
      <Section
        title="Requirements"
        aside={
          <span className="flex items-center gap-5">
            {access.isTeam && drafts > 0 && <span title="Drafts restate the client brief. Only active requirements are shown to the client.">{drafts} draft, hidden from client</span>}
            {access.canEdit && (
              <Sheet wide trigger="Add" variant="action" title="Add requirement" triggerLabel="Add requirement">
                <ApiForm action={base} submitLabel="Add requirement" resetOnSuccess><RequirementFields prefix="new" /></ApiForm>
              </Sheet>
            )}
          </span>
        }
      >
        {reqs.length === 0 ? (
          <Empty>{access.isTeam ? "No requirements yet." : "No active requirements yet."}</Empty>
        ) : (
          <div className={tbl.wrap}>
            <table className={tbl.stack}>
              <thead>
                <tr>
                  <th className={tbl.th}>Code</th>
                  <th className={tbl.th}>Requirement</th>
                  <th className={tbl.th}>Metric</th>
                  <th className={`${tbl.th} pr-1.5! text-right`}><span className="sr-only">Comparator</span></th>
                  <th className={`${tbl.th} pr-1.5! text-right`}>Limit</th>
                  <th className={tbl.th}>Unit</th>
                  <th className={tbl.th}>Priority</th>
                  <th className={tbl.th}>Status</th>
                  <th className={`${tbl.th} text-right`}>Rev</th>
                  {access.canEdit && <th className={tbl.th}><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {reqs.map((r) => {
                  const h = history.filter((a) => a.entityId === r.id);
                  const quant = Boolean(r.comparator && r.threshold !== null);
                  const mono = `${tbl.td} font-mono text-[12.5px]`;
                  return (
                    <tr key={r.id} id={r.code} className="scroll-mt-24 target:[&>td]:bg-studio-cyan/10">
                      <td className={`${mono} whitespace-nowrap`}>{r.code}</td>
                      <td className={`${tbl.td} md:min-w-64`} data-full>
                        <span className="font-medium">{r.title}</span>
                        <span className="mt-0.5 block text-[12.5px] text-studio-mute">{human(r.category)}</span>
                        {(r.description || r.acceptanceCriteria) && (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-[12.5px] text-studio-mute max-md:min-h-11">Detail</summary>
                            <div className="max-w-prose space-y-2 pt-2 text-[13px]">
                              {r.description && <p className="whitespace-pre-line">{r.description}</p>}
                              {r.acceptanceCriteria && <p><span className="text-studio-mute">Acceptance: </span>{r.acceptanceCriteria}</p>}
                            </div>
                          </details>
                        )}
                      </td>
                      <td className={mono} data-label="Metric" data-full>{quant ? r.metric ?? "value" : <span className="font-sans text-studio-mute">Qualitative</span>}</td>
                      <td className={`${mono} pr-1.5! md:text-right`} data-blank={!quant || undefined} data-label="Test">{quant && r.comparator}</td>
                      <td className={`${mono} pr-1.5! md:text-right`} data-blank={!quant || undefined} data-label="Limit">{quant && r.threshold}</td>
                      <td className={mono} data-blank={!quant || !r.unit || undefined} data-label="Unit">{quant && r.unit}</td>
                      <td className={`${tbl.td} ${r.priority === "MUST" ? "font-medium" : "text-studio-mute"}`} data-label="Priority">{human(r.priority)}</td>
                      <td className={tbl.td} data-label="Status"><Tag tone={r.status === "ACTIVE" ? "ok" : r.status === "DRAFT" ? "warn" : "neutral"}>{r.status}</Tag></td>
                      <td className={`${mono} md:text-right`} data-label="Rev">{r.revision}</td>
                      {access.canEdit && (
                        <td className={`${tbl.td} md:text-right`}>
                          <Sheet wide trigger="Edit" variant="text" title={`Edit ${r.code}`} description={`Saves as revision ${r.revision + 1}.`} triggerLabel={`Edit ${r.code}`}>
                            <ApiForm action={`${base}/${r.id}`} method="PATCH" submitLabel="Save revision"><RequirementFields r={r} prefix={`e-${r.id}`} /></ApiForm>
                            <div className="mt-10 border-t border-studio-line pt-5">
                              <SubHead>History</SubHead>
                              {h.length === 0 ? (
                                <p className="text-[13px] text-studio-mute">No recorded history.</p>
                              ) : (
                                <ol className="text-[13px]">
                                  {h.map((a) => {
                                    const m = (a.metadata ?? {}) as HistoryMeta;
                                    return (
                                      <li key={a.id} className="border-t border-studio-line py-2.5">
                                        <p><span className="font-medium">{a.action === "requirement.created" ? "Created, rev 1" : `Rev ${m.fromRevision} to ${m.revision}`}</span><span className="text-studio-mute">, {fmtDate(a.createdAt, true)}, {a.actor?.name ?? "system"}</span></p>
                                        {m.previous && (
                                          <ul className="mt-1 space-y-0.5 break-words">
                                            {Object.keys(m.previous).map((k) => (
                                              <li key={k} className="text-studio-mute"><span className="font-mono text-[12.5px]">{k}</span>: <del>{String(m.previous![k] ?? "empty")}</del> <ins className="text-studio-text no-underline">{String(m.next?.[k] ?? "empty")}</ins></li>
                                            ))}
                                          </ul>
                                        )}
                                      </li>
                                    );
                                  })}
                                </ol>
                              )}
                              {r.status === "DRAFT" && <ApiButton action={`${base}/${r.id}`} method="DELETE" confirm={`Delete draft ${r.code}?`} className="mt-6">Delete draft</ApiButton>}
                            </div>
                          </Sheet>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </Body>
  );
}
