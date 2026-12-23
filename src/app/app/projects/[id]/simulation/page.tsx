import Link from "next/link";
import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { projectModelsWhere, projectStudiesWhere } from "@/lib/models/access";
import { resultDTO, type CriterionEval } from "@/lib/models/dto";
import { fmtDate } from "@/lib/models/types";
import { act, Body, Empty, SafetyNotice, Section, Tag, tbl } from "@/components/app/ui";
import { Sheet } from "@/components/app/ui/dialog";
import { StatusBadge } from "@/components/ui/status";
import { ClientVisibleToggle } from "@/components/simulation/client-visible-toggle";
import { JobLive } from "@/components/simulation/job-live";
import { STUDY_TYPE_LABELS } from "@/lib/simulation/config";

export const metadata = { title: "Simulation" };

type Params = Promise<{ id: string }>;

const STUDY_TYPE_LABEL: Record<string, string> = Object.fromEntries(Object.entries(STUDY_TYPE_LABELS).map(([k, v]) => [k, v.label]));

function studioSimulateHref(slug: string, revision: number) {
  return `/studio/${encodeURIComponent(slug)}?rev=${revision}&mode=SIMULATE`;
}
function studioResultsHref(slug: string, jobId: string) {
  return `/studio/${encodeURIComponent(slug)}?mode=RESULTS&job=${encodeURIComponent(jobId)}`;
}

function CriteriaSummary({ evals }: { evals: CriterionEval[] | null }) {
  if (!evals) return <span className="text-studio-mute text-[12.5px]">Not solved</span>;
  if (evals.length === 0) return <span className="text-studio-mute text-[12.5px]">None</span>;
  const pass = evals.filter((e) => e.status === "PASSED").length;
  const fail = evals.filter((e) => e.status === "FAILED").length;
  const other = evals.length - pass - fail;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {pass > 0 && <StatusBadge status="PASSED" label={`${pass} passed`} />}
      {fail > 0 && <StatusBadge status="FAILED" label={`${fail} failed`} />}
      {other > 0 && <StatusBadge status="NOT_EVALUATED" label={`${other} not evaluated`} />}
    </span>
  );
}

export default async function SimulationTab({ params }: { params: Params }) {
  const { id } = await params;
  const { access } = await projectPage(id);
  const isTeam = access.isTeam;
  const canEdit = access.canEdit;
  const canToggle = isTeam && (access.canEdit || access.canManage);

  const [studies, eligible] = await Promise.all([
    db.simulationStudy.findMany({
      where: projectStudiesWhere(access, id),
      orderBy: { createdAt: "desc" },
      include: {
        revision: { select: { revision: true, label: true, model: { select: { slug: true, name: true, projectId: true } } } },
        material: { select: { name: true } },
        jobs: {
          orderBy: { queuedAt: "desc" },
          // Explicit select: worker ids and logs never reach this page.
          select: {
            id: true,
            status: true,
            stage: true,
            progress: true,
            error: true,
            cancelRequested: true,
            inputHash: true,
            solver: true,
            solverVersion: true,
            queuedAt: true,
            startedAt: true,
            finishedAt: true,
            result: true,
          },
        },
      },
    }),
    canEdit
      ? db.modelRevision.findMany({
          where: { status: "READY", feaEligible: true, model: projectModelsWhere(access, id) },
          orderBy: [{ model: { name: "asc" } }, { revision: "desc" }],
          select: { id: true, revision: true, label: true, sourceFormat: true, model: { select: { slug: true, name: true } } },
        })
      : Promise.resolve([]),
  ]);

  const rows = studies.map((s) => {
    const latest = s.jobs[0] ?? null;
    const solved = s.jobs.find((j) => j.status === "SUCCEEDED" && j.result) ?? null;
    return { s, latest, evals: solved?.result ? resultDTO(solved.result).criteriaEvaluation : null };
  });
  return (
    <Body>
      {canEdit && (
        <div className="mb-5! flex items-center justify-between gap-4 text-[13.5px] text-studio-mute">
          <span className="tabular-nums">{studies.length} {studies.length === 1 ? "study" : "studies"}</span>
          <Sheet trigger="New study" variant="action" title="New study" description="Choose the revision to simulate. Set-up opens in the Studio.">
            {eligible.length === 0 ? (
              <p className="text-[14px] leading-relaxed">No revision can be simulated yet. Upload STEP, IGES or BREP and wait for Ready. Mesh formats (STL, OBJ, glTF) cannot be meshed for FEA.</p>
            ) : (
              <ul>
                {eligible.map((r) => (
                  <li key={r.id} className="border-t border-studio-line last:border-b">
                    <Link href={studioSimulateHref(r.model.slug, r.revision)} className="group flex min-h-14 items-center justify-between gap-4 text-[14px]">
                      <span className="font-medium text-studio-cyan underline-offset-4 group-hover:underline">{r.model.name}</span>
                      <span className="font-mono text-[12.5px] text-studio-mute">R{r.revision} {r.sourceFormat}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        </div>
      )}

      {rows.length === 0 && <Empty>{isTeam ? "No studies yet." : "Nothing released yet."}</Empty>}

      {rows.map(({ s, latest, evals }) => (
        <Section
          key={s.id}
          id={`study-${s.id}`}
          title={s.name}
          aside={
            <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
              {canEdit && <Link href={studioSimulateHref(s.revision.model.slug, s.revision.revision)} aria-label={`Edit ${s.name} in the Studio`} className={act}>Edit in Studio</Link>}
              {isTeam && (canToggle && s.revision.model.projectId === id ? <ClientVisibleToggle studyId={s.id} initial={s.clientVisible} studyName={s.name} /> : <Tag tone={s.clientVisible ? "cyan" : "neutral"}>{s.clientVisible ? "Released" : "Internal"}</Tag>)}
            </span>
          }
        >
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 pb-6 text-[13.5px] md:grid-cols-4">
            {([["Analysis", STUDY_TYPE_LABEL[s.type] ?? s.type], ["Model", <span key="m">{s.revision.model.name} <span className="font-mono text-[12.5px]">R{s.revision.revision}</span></span>], ["Material", s.material?.name ?? "Not assigned"], ["Criteria", <CriteriaSummary key="c" evals={evals} />]] as [string, React.ReactNode][]).map(([k, v]) => (
              <div key={k}><dt className="text-[12.5px] text-studio-mute">{k}</dt><dd className="mt-0.5">{v}</dd></div>
            ))}
          </dl>
          {!latest ? (
            <Empty>Not submitted.</Empty>
          ) : (
            <div className={tbl.wrap}>
              <table className={tbl.stack}>
                <thead>
                  <tr>
                    <th className={`${tbl.th} md:w-[34%]`}>Job</th>
                    <th className={tbl.th}>Queued</th>
                    <th className={tbl.th}>Finished</th>
                    <th className={tbl.th}>Solver</th>
                    <th className={tbl.th}>Input hash</th>
                    <th className={tbl.th}><span className="sr-only">Results</span></th>
                  </tr>
                </thead>
                <tbody>
                  {s.jobs.map((j) => (
                    <tr key={j.id} id={`job-${j.id}`}>
                      <td className={tbl.td}>
                        {j.status === "QUEUED" || j.status === "RUNNING" ? (
                          <JobLive jobId={j.id} canCancel={canEdit} initial={{ status: j.status, stage: j.stage, progress: j.progress, cancelRequested: j.cancelRequested, error: j.error }} />
                        ) : (
                          <>
                            <StatusBadge status={j.status} />
                            {j.error && <p className={`mt-0.5 max-w-md break-words text-[12.5px] ${j.status === "FAILED" ? "text-bad" : "text-studio-mute"}`}>{j.error}</p>}
                          </>
                        )}
                      </td>
                      <td className={tbl.td} data-label="Queued">{fmtDate(j.queuedAt)}</td>
                      <td className={tbl.td} data-label="Finished" data-blank={!j.finishedAt || undefined}>{fmtDate(j.finishedAt)}</td>
                      <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Solver" data-blank={!j.solver || undefined}>{[j.solver, j.solverVersion].filter(Boolean).join(" ") || "—"}</td>
                      <td className={`${tbl.td} font-mono text-[12.5px] text-studio-mute`} data-label="Input hash"><span title={`sha256 ${j.inputHash}`}>{j.inputHash.slice(0, 12)}</span></td>
                      <td className={`${tbl.td} md:text-right`} data-blank={!(j.status === "SUCCEEDED" && j.result) || undefined}>
                        {j.status === "SUCCEEDED" && j.result && (
                          <span className="inline-flex gap-4">
                            <Link href={`/app/projects/${id}/results#job-${j.id}`} className={act}>Results</Link>
                            <Link href={studioResultsHref(s.revision.model.slug, j.id)} className={act}>Studio</Link>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      ))}
      <SafetyNotice />
    </Body>
  );
}
