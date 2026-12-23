import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUserPage } from "@/lib/auth/session";
import { HttpError } from "@/lib/http";
import { requireModel, studiesVisibleWhere } from "@/lib/models/access";
import { modelDTO, revisionDTO } from "@/lib/models/dto";
import { fmtBboxSize, fmtDate, fmtInt, fmtNum } from "@/lib/models/types";
import { OWNERSHIP, industryName } from "@/lib/taxonomy";
import { act, Dl, Empty, Facts, human, PageHeader, Plate, Section, Split, Tag, tbl } from "@/components/app/ui";
import { Sheet } from "@/components/app/ui/dialog";
import { ButtonLink } from "@/components/ui/button";
import { DemoLabel, StatusBadge } from "@/components/ui/status";
import { ModelMetaForm } from "@/components/library/model-meta-form";
import { ModelUpload } from "@/components/library/upload";

export const dynamic = "force-dynamic";

type Params = Promise<{ modelId: string }>;

async function load(modelId: string) {
  const user = await requireUserPage();
  if (modelId.length > 200) notFound();
  try {
    const { model, perms } = await requireModel(user, modelId);
    return { user, model, perms };
  } catch (e) {
    if (e instanceof HttpError && (e.status === 404 || e.status === 403)) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: { params: Params }) {
  const { modelId } = await params;
  try {
    const { model } = await load(modelId);
    return { title: model.name };
  } catch {
    return { title: "Model" };
  }
}

const STUDY_TYPE: Record<string, string> = {
  STATIC_STRUCTURAL: "Static structural",
  MODAL: "Modal",
  THERMAL_STEADY: "Steady thermal",
  CFD: "CFD",
  MOTION: "Motion",
};

export default async function ModelPage({ params }: { params: Params }) {
  const { modelId } = await params;
  const { user, model, perms } = await load(modelId);

  // Project details only for users with access to the project itself (a PUBLIC model must not leak its project).
  const showProject = Boolean(model.projectId && perms.access);
  const [revisionRows, studies, project] = await Promise.all([
    db.modelRevision.findMany({ where: { modelId: model.id }, orderBy: { revision: "desc" } }),
    db.simulationStudy.findMany({
      where: { AND: [{ revision: { modelId: model.id } }, studiesVisibleWhere(user, perms, model)] },
      orderBy: { updatedAt: "desc" },
      include: {
        revision: { select: { revision: true } },
        material: { select: { name: true } },
        jobs: { orderBy: { queuedAt: "desc" }, take: 1, select: { id: true, status: true, finishedAt: true, queuedAt: true } },
      },
    }),
    showProject ? db.project.findUnique({ where: { id: model.projectId! }, select: { id: true, code: true, name: true } }) : Promise.resolve(null),
  ]);
  const revisions = revisionRows.map((r) => revisionDTO(r, { includeLog: perms.isTeam }));
  const dto = modelDTO(model);
  const latest = revisions[0];
  const ownershipLabel = OWNERSHIP[model.ownership as keyof typeof OWNERSHIP] ?? model.ownership;
  const studio = `/studio/${model.slug}`;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Workspace", href: "/app" }, { label: "Library", href: "/app/library" }, { label: model.name }]}
        title={model.name}
        actions={
          <>
            {perms.canEdit && (
              <Sheet wide trigger="New revision" title="New revision"><ModelUpload modelId={model.id} isAdmin={user.role === "ADMIN"} /></Sheet>
            )}
            <ButtonLink href={studio} variant="action" size="sm">Open in Studio</ButtonLink>
          </>
        }
      >
        <Facts
          className="mt-8"
          items={[
            ["Latest revision", latest ? <span key="r" className="flex flex-wrap items-center gap-x-3"><span className="font-mono text-[13px]">R{latest.revision} {latest.sourceFormat}</span><StatusBadge status={latest.status} /></span> : "None"],
            ["Visibility", <Tag key="v" tone={model.visibility === "PUBLIC" ? "warn" : model.visibility === "PROJECT" ? "cyan" : "neutral"}>{human(model.visibility)}</Tag>],
            ["Ownership", model.ownership === "SYNTHETIC_DEMO" ? <DemoLabel key="o" /> : ownershipLabel],
            ["Project", project ? <Link key="p" href={`/app/projects/${project.id}`} className={`${act} font-mono`}>{project.code}</Link> : model.projectId ? "Restricted" : "Library"],
          ]}
        />
      </PageHeader>
      <Split
        aside={
          <Plate className="space-y-9">
            <Section
              title="Details"
              id="details"
              aside={perms.canEdit && <Sheet wide trigger="Edit" variant="text" title="Edit details" triggerLabel="Edit model details"><ModelMetaForm model={dto} isAdmin={user.role === "ADMIN"} /></Sheet>}
            >
              <Dl
                items={[
                  ["Description", model.description],
                  ["Component", model.componentType],
                  ["Industry", model.industry ? industryName(model.industry) : null],
                  ["Discipline", model.discipline],
                  ["Tags", model.tags.length ? model.tags.join(", ") : null],
                  ["Updated", fmtDate(model.updatedAt)],
                ].filter((x): x is [string, string] => Boolean(x[1]))}
              />
            </Section>
            <Section title="Licence" id="licence">
              <Dl
                items={[
                  ["Licence", model.licence],
                  ["Attribution", model.attribution],
                  ["Source", model.sourceUrl ? <a key="s" href={model.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className={`${act} break-all`}>{model.sourceUrl}</a> : null],
                ].filter((x) => Boolean(x[1])) as [string, React.ReactNode][]}
              />
              {model.ownership === "CLIENT_OWNED" && <p className="mt-3 text-[12.5px] text-studio-mute">Client-owned. Never public without the client&apos;s agreement.</p>}
            </Section>
          </Plate>
        }
      >
        <Plate className="space-y-12">
          <Section title="Revisions" id="revisions" aside={revisions.length}>
            {revisions.length === 0 ? (
              <Empty>No revisions yet.</Empty>
            ) : (
              <ul>
                {revisions.map((r) => (
                  <li key={r.id} className="border-t border-studio-line py-5 first:border-t-0 first:pt-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <span className="text-[24px] font-medium leading-none tracking-[-0.04em]">R{r.revision}</span>
                        <span className="font-mono text-[12.5px]">{r.sourceFormat}</span>
                        <StatusBadge status={r.status} />
                        {r.status === "READY" && (r.feaEligible ? <Tag tone="ok">FEA eligible</Tag> : <Tag>View only</Tag>)}
                      </p>
                      <Link href={`${studio}?rev=${r.revision}`} aria-label={`Open revision ${r.revision} in the Studio`} className={act}>Studio</Link>
                    </div>
                    {(r.label || r.changeNote) && <p className="mt-1.5 text-[13.5px]">{r.label}{r.changeNote && <span className="text-studio-mute">{r.label ? ". " : ""}{r.changeNote}</span>}</p>}
                    <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-4">
                      {([["Size", fmtBboxSize(r.bbox, r.units)], ["Volume, mm³", fmtNum(r.volume, 5)], ["Surface, mm²", fmtNum(r.surfaceArea, 5)], ["Triangles", fmtInt(r.triangleCount)]] as const).map(([k, v]) => (
                        <div key={k}><dt className="text-[12.5px] text-studio-mute">{k}</dt><dd className="mt-0.5 font-mono text-[12.5px]">{v}</dd></div>
                      ))}
                    </dl>
                    {r.integrity.length > 0 && (
                      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5" aria-label="Integrity checks">
                        {r.integrity.map((c, i) => <li key={i} title={c.detail ?? undefined}><StatusBadge status={c.status} label={c.name} />{c.status !== "PASSED" && c.detail && <span className="block pl-5 text-[12.5px] text-studio-mute">{c.detail}</span>}</li>)}
                      </ul>
                    )}
                    {r.status === "FAILED" && r.processingLog && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-[13px]">Processing log</summary>
                        <pre className="mt-2 max-h-56 overflow-auto bg-studio-raised p-3 font-mono text-[12px] whitespace-pre-wrap">{r.processingLog}</pre>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Simulation studies" id="studies" aside={studies.length || undefined}>
            {studies.length === 0 ? (
              <Empty>{perms.isTeam ? "No studies yet." : "Nothing released yet."}</Empty>
            ) : (
              <div className={tbl.wrap}>
                <table className={tbl.stack}>
                  <thead>
                    <tr>
                      <th className={tbl.th}>Study</th>
                      <th className={tbl.th}>Revision</th>
                      <th className={tbl.th}>Material</th>
                      <th className={tbl.th}>Latest job</th>
                      {perms.isTeam && <th className={tbl.th}>Access</th>}
                      <th className={tbl.th}><span className="sr-only">Studio</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {studies.map((s) => {
                      const job = s.jobs[0];
                      const solved = job?.status === "SUCCEEDED";
                      return (
                        <tr key={s.id}>
                          <td className={tbl.td}><span className="font-medium">{s.name}</span><span className="mt-0.5 block text-[12.5px] text-studio-mute">{STUDY_TYPE[s.type] ?? s.type}</span></td>
                          <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Revision">R{s.revision.revision}</td>
                          <td className={tbl.td} data-label="Material">{s.material?.name ?? "Not assigned"}</td>
                          <td className={tbl.td} data-label="Latest job">{job ? <StatusBadge status={job.status} /> : "Not submitted"}</td>
                          {perms.isTeam && <td className={tbl.td} data-label="Access">{s.clientVisible ? <Tag tone="cyan">Released</Tag> : <Tag>Internal</Tag>}</td>}
                          <td className={`${tbl.td} md:text-right`}><Link href={solved ? `${studio}?mode=RESULTS&job=${job.id}` : `${studio}?mode=SIMULATE`} aria-label={`${solved ? "Results" : "Set up"}: ${s.name}`} className={act}>{solved ? "Results" : "Set up"}</Link></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="mt-4 text-[12.5px] text-studio-mute">Simulation alone does not establish safety or certification.</p>
              </div>
            )}
          </Section>
        </Plate>
      </Split>
    </>
  );
}
