import type { Industry, PortfolioProject, Service } from "@prisma/client";
import { db } from "@/lib/db";
import { requireRolePage } from "@/lib/workspace/guards";
import { DESIGNATION, INDUSTRIES, PROJECT_TYPES } from "@/lib/taxonomy";
import { DemoLabel } from "@/components/ui/status";
import { ApiButton, ApiForm } from "@/components/app/api-form";
import { Body, Empty, Notice, PageHeader, SubHead, Tag, tbl, human } from "@/components/app/ui";
import { LinkTabs } from "@/components/app/ui/tabs";
import { Sheet } from "@/components/app/ui/dialog";
import { cn } from "@/components/ui/cn";
import { Field, fileInputClass, Input, Select, Textarea } from "@/components/ui/field";

export const metadata = { title: "Content" };

const TYPES = [
  ["services", "Services"],
  ["industries", "Industries"],
  ["portfolio", "Portfolio"],
] as const;

function Published({ published }: { published: boolean }) {
  return (
    <>
      <input type="hidden" name="published" value="false" />
      <label className="flex h-9 items-center gap-3 text-[13.5px]">
        <input type="checkbox" name="published" value="true" defaultChecked={published} /> Published
      </label>
    </>
  );
}

function ServiceFields({ s, p }: { s?: Service; p: string }) {
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field tone="studio" label="Title" required htmlFor={`${p}-t`}><Input tone="studio" id={`${p}-t`} name="title" defaultValue={s?.title} /></Field>
        <Field tone="studio" label="Slug" required htmlFor={`${p}-s`}><Input tone="studio" id={`${p}-s`} name="slug" defaultValue={s?.slug} /></Field>
        <Field tone="studio" label="Group" htmlFor={`${p}-g`}>
          <Select tone="studio" id={`${p}-g`} name="group" defaultValue={s?.group ?? "DESIGN"}>
            {["DESIGN", "ANALYSIS", "VALIDATION", "DOCUMENTATION", "SECTOR", "SOFTWARE", "DIGITAL"].map((g) => <option key={g} value={g}>{human(g)}</option>)}
          </Select>
        </Field>
        <Field tone="studio" label="Availability" hint="Implemented only if the platform runs it" htmlFor={`${p}-a`}>
          <Select tone="studio" id={`${p}-a`} name="availability" defaultValue={s?.availability ?? "MANUAL"}>
            <option value="IMPLEMENTED">Implemented on the platform</option>
            <option value="MANUAL">Delivered manually by engineers</option>
            <option value="PLANNED">Planned</option>
          </Select>
        </Field>
      </div>
      <Field tone="studio" label="Availability note" htmlFor={`${p}-an`}><Input tone="studio" id={`${p}-an`} name="availabilityNote" defaultValue={s?.availabilityNote ?? ""} /></Field>
      <Field tone="studio" label="Summary" required htmlFor={`${p}-su`}><Textarea tone="studio" id={`${p}-su`} name="summary" rows={2} defaultValue={s?.summary} /></Field>
      <Field tone="studio" label="Body" required htmlFor={`${p}-b`}><Textarea tone="studio" id={`${p}-b`} name="body" rows={5} defaultValue={s?.body} /></Field>
      <Field tone="studio" label="Deliverables (one per line)" htmlFor={`${p}-d`}><Textarea tone="studio" id={`${p}-d`} name="deliverables" rows={3} defaultValue={s?.deliverables.join("\n")} /></Field>
      <div className="flex items-end gap-6">
        <Field tone="studio" label="Sort order" htmlFor={`${p}-o`}><Input tone="studio" id={`${p}-o`} name="sortOrder" type="number" defaultValue={s?.sortOrder ?? 0} className="w-24" /></Field>
        <Published published={s?.published ?? false} />
      </div>
    </>
  );
}

function IndustryFields({ i, p }: { i?: Industry; p: string }) {
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field tone="studio" label="Name" required htmlFor={`${p}-n`}><Input tone="studio" id={`${p}-n`} name="name" defaultValue={i?.name} /></Field>
        <Field tone="studio" label="Slug" required htmlFor={`${p}-s`}><Input tone="studio" id={`${p}-s`} name="slug" defaultValue={i?.slug} /></Field>
      </div>
      <Field tone="studio" label="Summary" required htmlFor={`${p}-su`}><Textarea tone="studio" id={`${p}-su`} name="summary" rows={2} defaultValue={i?.summary} /></Field>
      <Field tone="studio" label="Body" required htmlFor={`${p}-b`}><Textarea tone="studio" id={`${p}-b`} name="body" rows={5} defaultValue={i?.body} /></Field>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field tone="studio" label="Use cases (per line)" htmlFor={`${p}-u`}><Textarea tone="studio" id={`${p}-u`} name="useCases" rows={4} defaultValue={i?.useCases.join("\n")} /></Field>
        <Field tone="studio" label="Simulation types (per line)" htmlFor={`${p}-st`}><Textarea tone="studio" id={`${p}-st`} name="simulationTypes" rows={4} defaultValue={i?.simulationTypes.join("\n")} /></Field>
        <Field tone="studio" label="Workflow (per line)" htmlFor={`${p}-w`}><Textarea tone="studio" id={`${p}-w`} name="workflow" rows={4} defaultValue={i?.workflow.join("\n")} /></Field>
      </div>
      <div className="flex items-end gap-6">
        <Field tone="studio" label="Sort order" htmlFor={`${p}-o`}><Input tone="studio" id={`${p}-o`} name="sortOrder" type="number" defaultValue={i?.sortOrder ?? 0} className="w-24" /></Field>
        <Published published={i?.published ?? false} />
      </div>
    </>
  );
}

type Opt = { id: string; label: string };

function PortfolioFields({ x, p, models, jobs }: { x?: PortfolioProject; p: string; models: Opt[]; jobs: Opt[] }) {
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field tone="studio" label="Title" required htmlFor={`${p}-t`}><Input tone="studio" id={`${p}-t`} name="title" defaultValue={x?.title} /></Field>
        <Field tone="studio" label="Slug" required htmlFor={`${p}-s`}><Input tone="studio" id={`${p}-s`} name="slug" defaultValue={x?.slug} /></Field>
        <Field tone="studio" label="Industry" htmlFor={`${p}-i`}>
          <Select tone="studio" id={`${p}-i`} name="industry" defaultValue={x?.industry ?? INDUSTRIES[0].slug}>
            {INDUSTRIES.map((i) => <option key={i.slug} value={i.slug}>{i.name}</option>)}
          </Select>
        </Field>
        <Field tone="studio" label="Designation" hint="CLIENT requires disclosure approval" htmlFor={`${p}-d`}>
          <Select tone="studio" id={`${p}-d`} name="designation" defaultValue={x?.designation ?? "INTERNAL_DEMO"}>
            {Object.entries(DESIGNATION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field tone="studio" label="Client name (CLIENT only)" htmlFor={`${p}-cn`}><Input tone="studio" id={`${p}-cn`} name="clientName" defaultValue={x?.clientName ?? ""} /></Field>
        <Field tone="studio" label="Client disclosure approval note" hint="Who approved, when, how (e.g. email ref)" htmlFor={`${p}-ca`}><Input tone="studio" id={`${p}-ca`} name="clientApprovalNote" defaultValue={x?.clientApprovalNote ?? ""} /></Field>
      </div>
      <Field tone="studio" label="Summary" required htmlFor={`${p}-su`}><Textarea tone="studio" id={`${p}-su`} name="summary" rows={2} defaultValue={x?.summary} /></Field>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field tone="studio" label="Problem" required htmlFor={`${p}-pr`}><Textarea tone="studio" id={`${p}-pr`} name="problem" rows={3} defaultValue={x?.problem} /></Field>
        <Field tone="studio" label="Approach" required htmlFor={`${p}-ap`}><Textarea tone="studio" id={`${p}-ap`} name="approach" rows={3} defaultValue={x?.approach} /></Field>
        <Field tone="studio" label="Testing methodology" htmlFor={`${p}-te`}><Textarea tone="studio" id={`${p}-te`} name="testing" rows={3} defaultValue={x?.testing ?? ""} /></Field>
        <Field tone="studio" label="Validation findings" htmlFor={`${p}-fi`}><Textarea tone="studio" id={`${p}-fi`} name="findings" rows={3} defaultValue={x?.findings ?? ""} /></Field>
        <Field tone="studio" label="Disciplines (per line)" htmlFor={`${p}-di`}><Textarea tone="studio" id={`${p}-di`} name="disciplines" rows={3} defaultValue={x?.disciplines.join("\n")} /></Field>
        <Field tone="studio" label="Deliverables (per line)" htmlFor={`${p}-de`}><Textarea tone="studio" id={`${p}-de`} name="deliverables" rows={3} defaultValue={x?.deliverables.join("\n")} /></Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-[13px] font-medium">Project types</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-1.5">
          {PROJECT_TYPES.map((t) => (
            <label key={t.key} className="flex min-h-9 items-center gap-3 text-[13.5px]">
              <input type="checkbox" name="projectTypes" value={t.key} defaultChecked={x?.projectTypes.includes(t.key)} /> {t.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field tone="studio" label="Studio model link" hint="Published entries may only link PUBLIC models" htmlFor={`${p}-m`}>
          <Select tone="studio" id={`${p}-m`} name="modelId" defaultValue={x?.modelId ?? ""}>
            <option value="">None</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </Select>
        </Field>
        <Field tone="studio" label="Featured simulation job" hint="Succeeded jobs on PUBLIC models only" htmlFor={`${p}-j`}>
          <Select tone="studio" id={`${p}-j`} name="featuredJobId" defaultValue={x?.featuredJobId ?? ""}>
            <option value="">None</option>
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
          </Select>
        </Field>
      </div>
      <div className="flex items-end gap-6">
        <Field tone="studio" label="Sort order" htmlFor={`${p}-o`}><Input tone="studio" id={`${p}-o`} name="sortOrder" type="number" defaultValue={x?.sortOrder ?? 0} className="w-24" /></Field>
        <Published published={x?.published ?? false} />
      </div>
    </>
  );
}

type Metric = { label: string; value: number; unit: string; source: string; jobId?: string };
type GalleryItem = { fileId: string; caption?: string | null };

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireRolePage(["ADMIN"]);
  const type = (await searchParams).type ?? "services";
  const tab = TYPES.some(([k]) => k === type) ? type : "services";
  const api = `/api/admin/content/${tab}`;

  let list: React.ReactNode = null;
  let create: React.ReactNode = null;

  if (tab === "services") {
    const items = await db.service.findMany({ orderBy: [{ sortOrder: "asc" }, { title: "asc" }] });
    list = items.length === 0 ? <Empty>No services.</Empty> : (
      <ul className="border-b border-studio-line">
        {items.map((s) => (
          <li key={s.id} className="border-t border-studio-line py-4">
            <Row title={s.title} sub={`/${s.slug} · ${s.group.toLowerCase()}`} tags={<><Tag tone={s.availability === "IMPLEMENTED" ? "ok" : s.availability === "PLANNED" ? "warn" : "neutral"}>{s.availability}</Tag><PubTag p={s.published} /></>} toggle={<PubToggle api={`${api}/${s.id}`} published={s.published} />}>
              <ApiForm action={`${api}/${s.id}`} method="PATCH"><ServiceFields s={s} p={s.id} /></ApiForm>
              <ApiButton action={`${api}/${s.id}`} method="DELETE" confirm={`Delete service "${s.title}"?`} className="mt-10">Delete</ApiButton>
            </Row>
          </li>
        ))}
      </ul>
    );
    create = <ApiForm action={api} submitLabel="Create service" resetOnSuccess><ServiceFields p="new" /></ApiForm>;
  } else if (tab === "industries") {
    const items = await db.industry.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
    list = items.length === 0 ? <Empty>No industries.</Empty> : (
      <ul className="border-b border-studio-line">
        {items.map((i) => (
          <li key={i.id} className="border-t border-studio-line py-4">
            <Row title={i.name} sub={`/${i.slug}`} tags={<PubTag p={i.published} />} toggle={<PubToggle api={`${api}/${i.id}`} published={i.published} />}>
              <ApiForm action={`${api}/${i.id}`} method="PATCH"><IndustryFields i={i} p={i.id} /></ApiForm>
              <ApiButton action={`${api}/${i.id}`} method="DELETE" confirm={`Delete industry "${i.name}"?`} className="mt-10">Delete</ApiButton>
            </Row>
          </li>
        ))}
      </ul>
    );
    create = <ApiForm action={api} submitLabel="Create industry" resetOnSuccess><IndustryFields p="new" /></ApiForm>;
  } else {
    const [items, models, jobs] = await Promise.all([
      db.portfolioProject.findMany({ orderBy: [{ sortOrder: "asc" }, { title: "asc" }] }),
      db.model.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, slug: true, visibility: true, ownership: true } }),
      db.simulationJob.findMany({
        where: { status: "SUCCEEDED", study: { revision: { model: { visibility: "PUBLIC" } } } },
        orderBy: { finishedAt: "desc" },
        take: 100,
        select: { id: true, finishedAt: true, study: { select: { name: true, revision: { select: { revision: true, model: { select: { name: true } } } } } } },
      }),
    ]);
    const modelOpts = models.map((m) => ({ id: m.id, label: `${m.name} (${m.visibility.toLowerCase()}${m.ownership === "SYNTHETIC_DEMO" ? ", synthetic demo" : ""})` }));
    const jobOpts = jobs.map((j) => ({ id: j.id, label: `${j.study.revision.model.name} r${j.study.revision.revision} — ${j.study.name} (${j.id.slice(0, 8)})` }));
    list = items.length === 0 ? <Empty>No portfolio projects.</Empty> : (
      <ul className="border-b border-studio-line">
        {items.map((x) => {
          const metrics = (x.metrics as Metric[] | null) ?? [];
          const gallery = (x.gallery as GalleryItem[] | null) ?? [];
          const clientWarn = x.designation === "CLIENT" && (!x.clientName || !x.clientApprovalNote);
          return (
            <li key={x.id} className="border-t border-studio-line py-4">
              <Row
                title={x.title}
                sub={`/${x.slug} · ${x.industry}`}
                tags={
                  <>
                    {x.designation === "CLIENT" ? <Tag tone="cyan">Client project</Tag> : <DemoLabel kind={x.designation} />}
                    {clientWarn && <Tag tone="bad">No disclosure approval</Tag>}
                    <PubTag p={x.published} />
                  </>
                }
                toggle={<PubToggle api={`${api}/${x.id}`} published={x.published} />}
              >
                {clientWarn && (
                  <Notice tone="warn" className="mb-6">
                    Cannot be published until the client name and disclosure approval are recorded.
                  </Notice>
                )}
                <ApiForm action={`${api}/${x.id}`} method="PATCH"><PortfolioFields x={x} p={x.id} models={modelOpts} jobs={jobOpts} /></ApiForm>

                <div className="mt-10 border-t border-studio-line pt-5">
                  <SubHead>Verified metrics</SubHead>
                  {metrics.length === 0 ? (
                    <p className="text-[12.5px] text-studio-mute">None. Metrics come only from the featured job.</p>
                  ) : (
                    <table className={tbl.table}>
                      <tbody className="ws-stagger">
                        {metrics.map((m, i) => (
                          <tr key={i}>
                            <td className={tbl.td}>{m.label}</td>
                            <td className={tbl.td + " font-mono"}>{typeof m.value === "number" ? Number(m.value.toPrecision(5)) : String(m.value)} {m.unit}</td>
                            <td className={tbl.td + " font-mono text-[12.5px] text-studio-mute"}>{m.source}{m.jobId ? ` · ${m.jobId.slice(0, 8)}` : ""}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <ApiButton action={`${api}/${x.id}/metrics`} className="mt-2">Import from featured job</ApiButton>
                </div>

                <div className="mt-10 border-t border-studio-line pt-5">
                  <SubHead>Gallery ({gallery.length})</SubHead>
                  {gallery.length > 0 && (
                    <ul className="flex flex-wrap gap-3 mb-3">
                      {gallery.map((g) => (
                        <li key={g.fileId} className={cn("w-40", x.coverFileId === g.fileId && "outline-2 outline-offset-4 outline-studio-cyan")}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/api/files/${g.fileId}`} alt={g.caption ?? ""} className="h-24 w-full rounded-[12px] object-cover" />
                          <p className="mt-1 truncate text-[12.5px] text-studio-mute">{g.caption || "No caption"}</p>
                          <div className="flex gap-1 mt-1">
                            {x.coverFileId !== g.fileId && <ApiButton action={`${api}/${x.id}/gallery`} method="PATCH" body={{ fileId: g.fileId }}>Cover</ApiButton>}
                            <ApiButton action={`${api}/${x.id}/gallery`} method="DELETE" body={{ fileId: g.fileId }} confirm="Remove this image from the gallery?">Remove</ApiButton>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <ApiForm action={`${api}/${x.id}/gallery`} submitLabel="Upload image" pendingLabel="Uploading…" resetOnSuccess>
                    <div className="flex flex-wrap items-end gap-3">
                      <input name="file" type="file" accept=".png,.jpg,.jpeg,.webp" aria-label="Image file" className={`${fileInputClass} max-w-xs`} />
                      <Input tone="studio" name="caption" placeholder="Caption" aria-label="Caption" className="w-56" />
                      <label className="flex h-9 items-center gap-3 text-[13.5px]"><input type="checkbox" name="cover" /> Use as cover</label>
                    </div>
                    <p className="text-[12.5px] text-studio-mute">Images are public. Upload only images you own or may publish, and never present a render as a photograph.</p>
                  </ApiForm>
                </div>
                <ApiButton action={`${api}/${x.id}`} method="DELETE" confirm={`Delete portfolio project "${x.title}"?`} className="mt-6">Delete project</ApiButton>
              </Row>
            </li>
          );
        })}
      </ul>
    );
    create = <ApiForm action={api} submitLabel="Create portfolio project" resetOnSuccess><PortfolioFields p="new" models={modelOpts} jobs={jobOpts} /></ApiForm>;
  }

  const noun = tab === "portfolio" ? "portfolio project" : tab === "services" ? "service" : "industry";
  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Content" }]} title="Site content" actions={<Sheet wide trigger={`Add ${noun}`} variant="action" title={`Add ${noun}`}>{create}</Sheet>}>
        <LinkTabs className="mt-8" label="Content type" items={TYPES.map(([k, label]) => ({ key: k, href: `?type=${k}`, label, active: tab === k }))} />
      </PageHeader>
      <Body>{list}</Body>
    </>
  );
}

function Row({ title, sub, tags, toggle, children }: { title: string; sub: string; tags: React.ReactNode; toggle: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid items-center gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
      <div className="min-w-0"><p className="font-medium">{title}</p><p className="mt-0.5 truncate font-mono text-[12.5px] text-studio-mute">{sub}</p></div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">{tags}</div>
      <div className="flex items-center gap-4 md:justify-self-end">
        <Sheet wide trigger="Edit" variant="text" title={title} triggerLabel={`Edit ${title}`}>{children}</Sheet>
        {toggle}
      </div>
    </div>
  );
}

function PubTag({ p }: { p: boolean }) {
  return p ? <Tag tone="ok">Published</Tag> : <Tag>Draft</Tag>;
}

function PubToggle({ api, published }: { api: string; published: boolean }) {
  return <ApiButton action={api} method="PATCH" body={{ published: !published }}>{published ? "Unpublish" : "Publish"}</ApiButton>;
}
