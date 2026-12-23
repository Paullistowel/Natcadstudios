import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { checksWhere, requirementsWhere } from "@/lib/workspace/visibility";
import { CHECK_CATEGORIES, CHECK_SOURCES, CHECK_STATUSES, COMPARATORS } from "@/lib/workspace/engineering";
import { loadTraceability } from "@/lib/workspace/project-data";
import { StatusBadge } from "@/components/ui/status";
import { ApiForm } from "@/components/app/api-form";
import { act, Body, Empty, FilterField, fmtDate, human, SafetyNotice, Section, Tag, tbl } from "@/components/app/ui";
import { FilterBar } from "@/components/app/filter-bar";
import { Sheet } from "@/components/app/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";

export const metadata = { title: "Validation" };

const SOURCE: Record<string, string> = { AUTOMATED: "Automated", SOLVER: "Solver", PHYSICAL_TEST: "Physical test", ENGINEERING_REVIEW: "Review" };

const GROUPS = [["SIMULATION", "Simulation"], ["TEST", "Test"], ["REVIEW", "Review"]] as const;

/** 5 significant figures, trailing decimal zeros removed. */
const fig = (n: number) => String(Number(n.toPrecision(5)));

type Ref = { type?: string; id?: string; caseId?: string };

function evidenceLink(projectId: string, ref: Ref | null) {
  if (!ref?.type) return null;
  switch (ref.type) {
    case "SIMULATION_JOB":
      return { href: `/app/projects/${projectId}/simulation?job=${ref.id}`, label: "Simulation job" };
    case "TEST_RECORD":
      return { href: `/app/projects/${projectId}/testing`, label: "Test record" };
    case "MODEL_REVISION":
      return { href: `/app/projects/${projectId}/models`, label: "Model revision" };
    case "FILE":
      return { href: `/api/files/${ref.id}?download=1`, label: "File" };
    default:
      return null;
  }
}

type SP = Promise<{ status?: string; source?: string; category?: string; requirement?: string }>;

export default async function ValidationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const { access } = await projectPage(id);
  const and: Prisma.ValidationCheckWhereInput[] = [checksWhere(access)];
  if (sp.status && (CHECK_STATUSES as readonly string[]).includes(sp.status)) and.push({ status: sp.status as (typeof CHECK_STATUSES)[number] });
  if (sp.source) and.push({ source: sp.source });
  if (sp.category) and.push({ category: sp.category });
  if (sp.requirement === "none") and.push({ requirementId: null });
  else if (sp.requirement) and.push({ requirementId: sp.requirement });

  const [checks, requirements, matrix] = await Promise.all([
    db.validationCheck.findMany({ where: { AND: and }, orderBy: [{ updatedAt: "desc" }], include: { requirement: { select: { id: true, code: true } } } }),
    db.requirement.findMany({ where: { AND: [requirementsWhere(access), { status: { not: "SUPERSEDED" } }] }, orderBy: { code: "asc" }, select: { id: true, code: true, title: true } }),
    loadTraceability(access),
  ]);
  const reviewers = new Map((await db.user.findMany({ where: { id: { in: checks.map((c) => c.reviewerId).filter(Boolean) as string[] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const base = `/api/projects/${id}/checks`;
  const filtered = Boolean(sp.status || sp.source || sp.category || sp.requirement);

  const { summary } = matrix;

  return (
    <Body>
      <Section
        title="Traceability"
        id="matrix"
        aside={
          <span className="flex flex-wrap gap-x-5 gap-y-1">
            <StatusBadge status="PASSED" label={`${summary.PASSED} passed`} />
            {summary.FAILED > 0 && <StatusBadge status="FAILED" label={`${summary.FAILED} failed`} />}
            {summary.WARNING > 0 && <StatusBadge status="WARNING" label={`${summary.WARNING} warning`} />}
            {summary.NOT_EVALUATED > 0 && <StatusBadge status="NOT_EVALUATED" label={`${summary.NOT_EVALUATED} not evaluated`} />}
            {summary.NO_EVIDENCE > 0 && <Tag tone="warn">{`${summary.NO_EVIDENCE} without evidence`}</Tag>}
          </span>
        }
      >
        {matrix.rows.length === 0 ? (
          <Empty>No requirements to trace.</Empty>
        ) : (
          <div className={tbl.wrap}>
            <table className={`${tbl.table} ${tbl.pin} min-w-[46rem] table-fixed`}>
              <colgroup><col className="w-[34%]" /><col /><col /><col /><col className="w-[15%]" /></colgroup>
              <thead>
                <tr>
                  <th className={tbl.th}>Requirement</th>
                  {GROUPS.map(([k, v]) => <th key={k} className={`${tbl.th} border-l border-l-studio-line pl-4`}>{v}</th>)}
                  <th className={`${tbl.th} border-l border-l-studio-line pl-4`} title="Failed if any evidence failed; warning if any warning; passed only when all evidence passed.">Overall</th>
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((r) => (
                  <tr key={r.requirement.id}>
                    <td className={tbl.td}>
                      <Link href={`/app/projects/${id}/requirements#${r.requirement.code}`} className={`${act} font-mono`}>{r.requirement.code}</Link>
                      <span className="mt-0.5 line-clamp-2 text-[13px]" title={r.requirement.title}>{r.requirement.title}</span>
                    </td>
                    {GROUPS.map(([g]) => (
                      <td key={g} className={`${tbl.td} border-l pl-4`}>
                        {r.evidence[g].length === 0 ? (
                          <span className="text-studio-mute" aria-label="No evidence">—</span>
                        ) : (
                          <ul className="space-y-1.5">{r.evidence[g].map((e) => <li key={e.id}><StatusBadge status={e.status} label={e.label} /><span className="sr-only">, {human(e.status)}</span></li>)}</ul>
                        )}
                      </td>
                    ))}
                    <td className={`${tbl.td} border-l pl-4 ${r.overall === "NO_EVIDENCE" ? "bg-warn/10" : r.overall === "FAILED" ? "bg-bad/10" : ""}`}>{r.overall === "NO_EVIDENCE" ? <Tag tone="warn">No evidence</Tag> : <StatusBadge status={r.overall} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {matrix.unlinked.length > 0 && <p className="mt-3 text-[13px] text-studio-mute">{matrix.unlinked.length} {matrix.unlinked.length === 1 ? "check is" : "checks are"} not linked to a requirement.</p>}
      </Section>

      <Section
        title="Checks"
        id="checks"
        aside={
          <span className="flex items-center gap-5">
            <a href={`${base}/export`} download className={act}>Export CSV</a>
            {access.canEdit && (
              <Sheet wide trigger="Add review" variant="action" title="Add review check">
                <ApiForm action={base} submitLabel="Add check" resetOnSuccess>
                  <Field tone="studio" label="Check" required htmlFor="ck-name"><Input tone="studio" id="ck-name" name="name" /></Field>
                  <div className="grid gap-x-4 gap-y-5 sm:grid-cols-3">
                    <Field tone="studio" label="Requirement" htmlFor="ck-req">
                      <Select tone="studio" id="ck-req" name="requirementId"><option value="">None</option>{requirements.map((r) => <option key={r.id} value={r.id}>{r.code} {r.title.slice(0, 50)}</option>)}</Select>
                    </Field>
                    <Field tone="studio" label="Category" htmlFor="ck-cat">
                      <Select tone="studio" id="ck-cat" name="category" defaultValue="REQUIREMENT">{CHECK_CATEGORIES.map((x) => <option key={x} value={x}>{human(x)}</option>)}</Select>
                    </Field>
                    <Field tone="studio" label="Status" htmlFor="ck-st"><Select tone="studio" id="ck-st" name="status" defaultValue="NOT_EVALUATED">{CHECK_STATUSES.map((x) => <option key={x} value={x}>{human(x)}</option>)}</Select></Field>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
                    <Field tone="studio" label="Measured" htmlFor="ck-m"><Input tone="studio" id="ck-m" name="measuredValue" inputMode="decimal" /></Field>
                    <Field tone="studio" label="Comparator" htmlFor="ck-c"><Select tone="studio" id="ck-c" name="comparator"><option value="">None</option>{COMPARATORS.map((x) => <option key={x} value={x}>{x}</option>)}</Select></Field>
                    <Field tone="studio" label="Limit" htmlFor="ck-t"><Input tone="studio" id="ck-t" name="threshold" inputMode="decimal" /></Field>
                    <Field tone="studio" label="Unit" htmlFor="ck-u"><Input tone="studio" id="ck-u" name="unit" /></Field>
                  </div>
                  <Field tone="studio" label="Evidence reviewed" htmlFor="ck-ev"><Textarea tone="studio" id="ck-ev" name="evidence" rows={2} /></Field>
                  <Field tone="studio" label="Notes" htmlFor="ck-n"><Textarea tone="studio" id="ck-n" name="notes" rows={2} /></Field>
                  <Field tone="studio" label="Corrective action" htmlFor="ck-ca"><Textarea tone="studio" id="ck-ca" name="correctiveAction" rows={2} /></Field>
                  <label className="flex min-h-9 items-center gap-3 text-[13.5px]"><input type="checkbox" name="clientVisible" /> Visible to client</label>
                </ApiForm>
              </Sheet>
            )}
          </span>
        }
      >
        <FilterBar clearHref={`/app/projects/${id}/validation`} active={filtered} label="Filter checks">
          <FilterField label="Status" className="md:w-40"><Select tone="studio" name="status" defaultValue={sp.status ?? ""}><option value="">All</option>{CHECK_STATUSES.map((x) => <option key={x} value={x}>{human(x)}</option>)}</Select></FilterField>
          <FilterField label="Source" className="md:w-40"><Select tone="studio" name="source" defaultValue={sp.source ?? ""}><option value="">All</option>{CHECK_SOURCES.map((x) => <option key={x} value={x}>{SOURCE[x]}</option>)}</Select></FilterField>
          <FilterField label="Category" className="md:w-48"><Select tone="studio" name="category" defaultValue={sp.category ?? ""}><option value="">All</option>{CHECK_CATEGORIES.map((x) => <option key={x} value={x}>{human(x)}</option>)}</Select></FilterField>
          <FilterField label="Requirement" className="md:w-36"><Select tone="studio" name="requirement" defaultValue={sp.requirement ?? ""}><option value="">All</option><option value="none">Unlinked</option>{requirements.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}</Select></FilterField>
        </FilterBar>

        <div className="mt-6">
          {checks.length === 0 ? (
            <Empty>{filtered ? "No checks match these filters." : access.isTeam ? "No checks yet." : "Nothing shared yet."}</Empty>
          ) : (
            <div className={tbl.wrap}>
              <table className={tbl.stack}>
                <thead>
                  <tr>
                    <th className={tbl.th}>Check</th>
                    <th className={tbl.th}>Requirement</th>
                    <th className={tbl.th}>Status</th>
                    <th className={`${tbl.th} text-right`}>Measured</th>
                    <th className={`${tbl.th} text-right`}>Limit</th>
                    <th className={tbl.th}>Evidence</th>
                    <th className={tbl.th}>Reviewed</th>
                    {access.canEdit && <th className={tbl.th}><span className="sr-only">Actions</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {checks.map((c) => {
                    const link = evidenceLink(id, c.evidenceRef as Ref | null);
                    return (
                      <tr key={c.id}>
                        <td className={`${tbl.td} md:min-w-52`}>
                          <span className="font-medium">{c.name}</span>
                          <span className="mt-0.5 block text-[12.5px] text-studio-mute">{SOURCE[c.source] ?? c.source}, {fmtDate(c.evaluatedAt ?? c.createdAt)}{access.isTeam && !c.clientVisible && ", internal"}</span>
                          {c.correctiveAction && <span className="mt-1 block text-[12.5px] text-warn">Action: {c.correctiveAction}</span>}
                          {c.notes && <span className="mt-1 block max-w-md whitespace-pre-line text-[12.5px]">{c.notes}</span>}
                        </td>
                        <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Requirement">{c.requirement?.code ?? "—"}</td>
                        <td className={tbl.td} data-label="Status"><StatusBadge status={c.status} /></td>
                        <td className={`${tbl.td} ${tbl.num} max-md:text-left!`} data-label="Measured">{c.measuredValue !== null ? `${fig(c.measuredValue)} ${c.unit ?? ""}` : "—"}</td>
                        <td className={`${tbl.td} ${tbl.num} max-md:text-left!`} data-label="Limit">{c.threshold !== null ? `${c.comparator ?? ""} ${fig(c.threshold)}` : "—"}</td>
                        <td className={`${tbl.td} max-w-60`} data-full data-label="Evidence">
                          {link ? <Link href={link.href} prefetch={false} className={act} title={c.evidence ?? undefined}>{link.label}</Link> : <span className="line-clamp-3 text-[12.5px] text-studio-mute" title={c.evidence ?? undefined}>{c.evidence ?? "—"}</span>}
                        </td>
                        <td className={tbl.td} data-label="Reviewed">{c.reviewerId ? <>{reviewers.get(c.reviewerId) ?? "Former user"}{c.reviewedAt && <span className="mt-0.5 block text-[12.5px] text-studio-mute">{fmtDate(c.reviewedAt)}</span>}</> : <span className="text-studio-mute">No</span>}</td>
                        {access.canEdit && (
                          <td className={`${tbl.td} md:text-right`}>
                            <Sheet trigger="Review" variant="text" title="Review check" description={c.name} triggerLabel={`Review ${c.name}`}>
                              {c.evidence && <p className="mb-6 whitespace-pre-line text-[13.5px]">{c.evidence}</p>}
                              <ApiForm action={`${base}/${c.id}`} method="PATCH" submitLabel="Save review" extra={{ reviewed: true }}>
                                {c.source === "ENGINEERING_REVIEW" && <Field tone="studio" label="Status" htmlFor={`rs-${c.id}`}><Select tone="studio" id={`rs-${c.id}`} name="status" defaultValue={c.status}>{CHECK_STATUSES.map((x) => <option key={x} value={x}>{human(x)}</option>)}</Select></Field>}
                                <Field tone="studio" label="Requirement" htmlFor={`rr-${c.id}`}><Select tone="studio" id={`rr-${c.id}`} name="requirementId" defaultValue={c.requirementId ?? ""}><option value="">None</option>{requirements.map((r) => <option key={r.id} value={r.id}>{r.code} {r.title.slice(0, 60)}</option>)}</Select></Field>
                                <Field tone="studio" label="Notes" htmlFor={`rn-${c.id}`}><Textarea tone="studio" id={`rn-${c.id}`} name="notes" rows={3} defaultValue={c.notes ?? ""} /></Field>
                                <Field tone="studio" label="Corrective action" htmlFor={`ra-${c.id}`}><Textarea tone="studio" id={`ra-${c.id}`} name="correctiveAction" rows={3} defaultValue={c.correctiveAction ?? ""} /></Field>
                                <input type="hidden" name="clientVisible" value="false" />
                                <label className="flex min-h-9 items-center gap-3 text-[13.5px]"><input type="checkbox" name="clientVisible" value="true" defaultChecked={c.clientVisible} /> Visible to client</label>
                              </ApiForm>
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
        </div>
      </Section>
      <SafetyNotice />
    </Body>
  );
}
