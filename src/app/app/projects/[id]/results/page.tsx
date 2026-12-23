import Link from "next/link";
import { z } from "zod";
import { db } from "@/lib/db";
import { projectPage } from "@/lib/workspace/guards";
import { projectStudiesWhere } from "@/lib/models/access";
import { resultDTO, type CriterionEval } from "@/lib/models/dto";
import { fmtDate, fmtInt, fmtNum, pctDelta } from "@/lib/models/types";
import { metricLabel as metricInfo, STUDY_TYPE_LABELS } from "@/lib/simulation/config";
import { limitationsFor } from "@/lib/simulation/limitations";
import { act, Body, Dl, Empty, Notice, SafetyNotice, Section, tbl } from "@/components/app/ui";
import { StatusBadge } from "@/components/ui/status";
import { CriteriaMarginChart, MetricByRevisionChart, type MarginRow, type MetricPoint } from "@/components/results/charts";

export const metadata = { title: "Results" };

type Params = Promise<{ id: string }>;

/** The subset of the immutable input snapshot (CONTRACTS §4) shown for traceability. Parsed defensively. */
const snapshotSchema = z
  .object({
    revision: z.object({ revision: z.number().optional(), sourceFormat: z.string().optional(), units: z.string().optional() }).partial().optional(),
    material: z.object({ name: z.string().optional(), yieldStrengthMpa: z.number().nullable().optional() }).partial().nullable().optional(),
    config: z.object({ mesh: z.object({ sizeMm: z.number().nullable().optional(), order: z.number().optional() }).partial().optional() }).partial().optional(),
    submittedAt: z.string().optional(),
  })
  .partial();

function metricLabel(metric: string) {
  return metricInfo(metric).label;
}

const mnum = (m: Record<string, unknown>, k: string) => (typeof m[k] === "number" && Number.isFinite(m[k]) ? (m[k] as number) : null);

/** Headline result of a thermal / modal job for the comparison table (solver values only). */
function keyResult(type: string, m: Record<string, unknown>) {
  if (type === "THERMAL_STEADY")
    return `T ${fmtNum(mnum(m, "min_temperature_c"), 4)} … ${fmtNum(mnum(m, "max_temperature_c"), 4)} °C · |q|max ${fmtNum(mnum(m, "max_heat_flux_w_m2"), 3)} W/m²`;
  if (type === "MODAL") {
    const f = Array.isArray(m.frequencies_hz) ? (m.frequencies_hz as number[]) : [];
    return f.length ? `f ${f.slice(0, 3).map((x) => fmtNum(x, 4)).join(", ")}${f.length > 3 ? ", …" : ""} Hz` : "—";
  }
  return null;
}

/** Signed relative margin: positive = compliant side of the threshold. Only from real values. */
function margin(c: CriterionEval): number | null {
  if (c.value == null || !Number.isFinite(c.value) || !Number.isFinite(c.threshold) || c.threshold === 0) return null;
  const t = Math.abs(c.threshold);
  if (c.comparator === "<=" || c.comparator === "<") return (c.threshold - c.value) / t;
  if (c.comparator === ">=" || c.comparator === ">") return (c.value - c.threshold) / t;
  return null;
}

function fmtMargin(c: CriterionEval) {
  const m = margin(c);
  if (c.value == null || !Number.isFinite(c.threshold)) return "—";
  const abs = c.comparator === ">=" || c.comparator === ">" ? c.value - c.threshold : c.threshold - c.value;
  const unit = c.unit && c.unit !== "–" && c.unit !== "-" ? ` ${c.unit}` : "";
  return `${abs >= 0 ? "+" : "−"}${fmtNum(Math.abs(abs), 3)}${unit}${m != null ? ` (${m >= 0 ? "+" : "−"}${Math.abs(m * 100).toFixed(1)}%)` : ""}`;
}

function vec(v: number[] | null, unit: string) {
  if (!v) return null;
  return (
    <span className="font-mono text-[12px] tabular-nums">
      [{v.map((x) => fmtNum(x, 4)).join(", ")}] {unit}
    </span>
  );
}

function meshQuality(q: Record<string, unknown> | null) {
  if (!q) return null;
  const n = (k: string) => (typeof q[k] === "number" ? (q[k] as number) : null);
  const parts = [
    n("minSICN") != null ? `min SICN ${fmtNum(n("minSICN"), 3)}` : null,
    n("meanSICN") != null ? `mean SICN ${fmtNum(n("meanSICN"), 3)}` : null,
    n("poorElements") != null ? `${fmtInt(n("poorElements"))} poor element(s)` : null,
  ].filter(Boolean);
  return parts.length ? <span className="font-mono text-[12px]">{parts.join(" · ")}</span> : null;
}

export default async function ResultsCentre({ params }: { params: Params }) {
  const { id } = await params;
  const { access } = await projectPage(id);

  const [jobs, requirements] = await Promise.all([
    // Only SUCCEEDED jobs with a stored solver result are results. Clients only see released studies.
    db.simulationJob.findMany({
      where: { status: "SUCCEEDED", result: { isNot: null }, study: projectStudiesWhere(access, id) },
      orderBy: { finishedAt: "asc" },
      // Explicit select: never load worker ids or logs into this page.
      select: {
        id: true,
        studyId: true,
        inputSnapshot: true,
        inputHash: true,
        solver: true,
        solverVersion: true,
        mesher: true,
        finishedAt: true,
        result: true,
        study: { select: { id: true, name: true, type: true, revision: { select: { revision: true, model: { select: { name: true, slug: true } } } } } },
      },
    }),
    db.requirement.findMany({ where: { projectId: id }, select: { id: true, code: true, title: true } }),
  ]);
  const reqById = new Map(requirements.map((r) => [r.id, r]));

  const rows = jobs
    .filter((j) => j.result)
    .map((j) => {
      const snap = snapshotSchema.safeParse(j.inputSnapshot);
      const s = snap.success ? snap.data : {};
      return {
        job: j,
        r: resultDTO(j.result!),
        revision: s.revision?.revision ?? j.study.revision.revision,
        material: s.material?.name ?? null,
        meshOrder: s.config?.mesh?.order ?? null,
        modelName: j.study.revision.model.name,
        modelSlug: j.study.revision.model.slug,
        type: j.study.type as string,
      };
    })
    .sort((a, b) => a.revision - b.revision || (a.job.finishedAt?.getTime() ?? 0) - (b.job.finishedAt?.getTime() ?? 0));

  const prevByStudy = new Map<string, number | null>();
  const deltas = new Map<string, string>();
  for (const x of rows) {
    if (prevByStudy.has(x.job.studyId)) deltas.set(x.job.id, pctDelta(prevByStudy.get(x.job.studyId), x.r.maxVonMisesMpa));
    prevByStudy.set(x.job.studyId, x.r.maxVonMisesMpa);
  }

  const point = (x: (typeof rows)[number], value: number | null): MetricPoint => ({
    jobId: x.job.id,
    revision: x.revision,
    seriesId: x.job.studyId,
    seriesName: x.job.study.name,
    modelName: x.modelName,
    finishedAt: x.job.finishedAt?.toISOString() ?? null,
    value,
  });

  const types = [...new Set(rows.map((x) => x.type))];
  const has = (t: string) => types.includes(t);
  const limitations = (
    <div className="space-y-3">
      <SafetyNotice />
      {(types.length === 0 || has("STATIC_STRUCTURAL")) && (
        <Notice>
          {types.length > 1 ? "Static structural: " : "All values are from "}a linear-elastic, small-strain static analysis with idealised boundary conditions and handbook material
          properties; they are engineering estimates for review, not a safety certification.
        </Notice>
      )}
      {has("THERMAL_STEADY") && <Notice>Steady-state thermal: {limitationsFor("THERMAL_STEADY")}</Notice>}
      {has("MODAL") && <Notice>Modal: {limitationsFor("MODAL")}</Notice>}
    </div>
  );
  const statics = rows.filter((x) => x.type === "STATIC_STRUCTURAL");

  if (rows.length === 0) {
    return (
      <Body>
        <Section title="Results"><Empty>{access.isTeam ? "No solved jobs yet." : "Nothing released yet."}</Empty></Section>
        {limitations}
      </Body>
    );
  }

  /** The three values that decide a job, set large. */
  const headline = (x: (typeof rows)[number]): [string, string, string][] => {
    const m = x.r.metrics;
    if (x.type === "THERMAL_STEADY")
      return [["Max temperature", fmtNum(mnum(m, "max_temperature_c"), 4), "°C"], ["Min temperature", fmtNum(mnum(m, "min_temperature_c"), 4), "°C"], ["Max heat flux", fmtNum(mnum(m, "max_heat_flux_w_m2"), 3), "W/m²"]];
    if (x.type === "MODAL")
      return [["First frequency", fmtNum(mnum(m, "first_frequency_hz"), 4), "Hz"], ["Modes", String(Array.isArray(m.frequencies_hz) ? m.frequencies_hz.length : 0), ""], ["Mass", fmtNum(x.r.massKg, 4), "kg"]];
    return [["Max von Mises", fmtNum(x.r.maxVonMisesMpa, 4), "MPa"], ["Max displacement", fmtNum(x.r.maxDisplacementMm, 4), "mm"], ["Min safety factor", x.r.minSafetyFactor != null ? fmtNum(x.r.minSafetyFactor, 3) : "—", ""]];
  };
  const num = `${tbl.td} ${tbl.num}`;
  const other = types.some((t) => t !== "STATIC_STRUCTURAL");

  return (
    <Body>
      {[...rows].reverse().map((x) => {
        const { job, r } = x;
        const evals = r.criteriaEvaluation;
        const marginRows: MarginRow[] = evals.map((c, i) => ({ key: `${job.id}-${i}`, label: metricLabel(c.metric), comparator: c.comparator, threshold: c.threshold, unit: c.unit, value: c.value, status: c.status, margin: margin(c) }));
        const imbalance = typeof r.metrics.equilibrium_imbalance_rel === "number" ? (r.metrics.equilibrium_imbalance_rel as number) : null;
        return (
          <Section
            key={job.id}
            id={`job-${job.id}`}
            title={job.study.name}
            aside={
              <span className="flex flex-wrap items-center gap-x-5">
                <a href={`/api/results/${job.id}/csv?kind=summary`} aria-label={`Summary CSV for ${job.study.name}`} className={act} download>Summary CSV</a>
                {r.fieldFileId ? <a href={`/api/results/${job.id}/csv?kind=nodal`} aria-label={`Nodal CSV for ${job.study.name}`} className={act} download>Nodal CSV</a> : <span>No field file</span>}
                <Link href={`/studio/${encodeURIComponent(x.modelSlug)}?mode=RESULTS&job=${encodeURIComponent(job.id)}`} aria-label={`Open ${job.study.name} in the Studio`} className={act}>Studio</Link>
              </span>
            }
          >
            <p className="text-[13px] text-studio-mute">{x.modelName} <span className="font-mono text-[12.5px]">R{x.revision}</span>, {(STUDY_TYPE_LABELS[x.type]?.label ?? x.type).toLowerCase()}, solved {fmtDate(job.finishedAt)}</p>
            <dl className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-3">
              {headline(x).map(([k, v, u]) => (
                <div key={k}><dt className="text-[12.5px] text-studio-mute">{k}</dt><dd className="mt-1 text-[40px] font-medium leading-none tabular-nums tracking-[-0.05em] lg:text-[52px]">{v}{u && <span className="ml-1.5 text-[17px] tracking-normal text-studio-mute">{u}</span>}</dd></div>
              ))}
            </dl>

            <div className="mt-9">
              {evals.length === 0 ? (
                <Empty>No acceptance criteria defined.</Empty>
              ) : (
                <div className="grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                  <div className={tbl.wrap}>
                    <table className={tbl.stack}>
                      <thead>
                        <tr>
                          <th className={tbl.th}>Criterion</th>
                          <th className={tbl.th}>Limit</th>
                          <th className={`${tbl.th} text-right`}>Value</th>
                          <th className={`${tbl.th} text-right`}>Margin</th>
                          <th className={tbl.th}>Status</th>
                          <th className={tbl.th}>Requirement</th>
                        </tr>
                      </thead>
                      <tbody>
                            {evals.map((c, i) => {
                              const req = c.requirementId ? reqById.get(c.requirementId) : undefined;
                              return (
                                <tr key={i} className={tbl.tr}>
                                  <td className={`${tbl.td} font-medium`}>{metricLabel(c.metric)}</td>
                                  <td className={`${tbl.td} font-mono text-[12.5px]`} data-label="Limit">
                                    {c.comparator} {fmtNum(c.threshold, 4)} {c.unit}
                                  </td>
                                  <td className={`${tbl.td} ${tbl.num} max-md:text-left!`} data-label="Value">
                                    {c.value != null ? `${fmtNum(c.value, 4)} ${c.unit}` : "—"}
                                  </td>
                                  <td className={`${tbl.td} ${tbl.num} max-md:text-left!`} data-label="Margin">{fmtMargin(c)}</td>
                                  <td className={tbl.td}>
                                    <StatusBadge status={c.status} />
                                  </td>
                                  <td className={tbl.td}>
                                    {req ? (
                                      <Link href={`/app/projects/${id}/requirements#${req.code}`} title={req.title} className={`${act} font-mono`}>
                                        {req.code}
                                      </Link>
                                    ) : (
                                      <span className="text-studio-mute">—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                      </tbody>
                    </table>
                  </div>
                  <CriteriaMarginChart rows={marginRows} idPrefix={`m-${job.id}`} />
                </div>
              )}
            </div>

            <details className="mt-6">
              <summary className="cursor-pointer text-[13px] text-studio-mute max-md:min-h-11">Solver record</summary>
              <div className="grid gap-x-12 gap-y-6 pt-4 xl:grid-cols-2">
                {x.type === "THERMAL_STEADY" ? (
                      <Dl
                        items={[
                          ["Max temperature", <span key="a" className="font-mono tabular-nums">{fmtNum(mnum(r.metrics, "max_temperature_c"), 5)} °C</span>],
                          ["Min temperature", <span key="b" className="font-mono tabular-nums">{fmtNum(mnum(r.metrics, "min_temperature_c"), 5)} °C</span>],
                          [
                            "Max heat flux |q|",
                            <span key="c">
                              <span className="font-mono tabular-nums">{fmtNum(mnum(r.metrics, "max_heat_flux_w_m2"), 4)} W/m²</span> <span className="text-[12.5px] text-studio-mute">integration-point max</span>
                            </span>,
                          ],
                          ["Heat in / out", <span key="d" className="font-mono tabular-nums">{fmtNum(mnum(r.metrics, "heat_in_w"), 4)} W / {fmtNum(mnum(r.metrics, "heat_out_w"), 4)} W</span>],
                          [
                            "Heat by boundary condition",
                            Array.isArray(r.metrics.heat_flow_by_bc_w) ? (
                              <span key="e" className="font-mono text-[12px] tabular-nums">
                                {(r.metrics.heat_flow_by_bc_w as { label: string; heatInW: number }[]).map((h) => `${h.label} ${h.heatInW >= 0 ? "+" : ""}${fmtNum(h.heatInW, 4)} W`).join(" · ")}
                              </span>
                            ) : null,
                          ],
                          ["Energy imbalance", mnum(r.metrics, "energy_imbalance_rel") != null ? <span key="f" className="font-mono tabular-nums">{mnum(r.metrics, "energy_imbalance_rel")!.toExponential(2)} (relative)</span> : null],
                          ["Residual ‖KT−f‖/‖f‖", r.residual != null ? <span key="g" className="font-mono tabular-nums">{r.residual.toExponential(2)}</span> : null],
                        ]}
                      />
                ) : x.type === "MODAL" ? (
                      <Dl
                        items={[
                          ["First natural frequency", mnum(r.metrics, "first_frequency_hz") != null ? <span key="a" className="font-mono tabular-nums">{fmtNum(mnum(r.metrics, "first_frequency_hz"), 5)} Hz</span> : <span key="a" className="text-studio-mute">Not evaluated (frequency shift)</span>],
                          [
                            "Frequencies",
                            <span key="b" className="font-mono text-[12px] tabular-nums">
                              {(Array.isArray(r.metrics.frequencies_hz) ? (r.metrics.frequencies_hz as number[]) : []).map((f, i) => `#${i + 1} ${fmtNum(f, 5)}`).join(" · ")} Hz
                            </span>,
                          ],
                          ["Rigid-body modes", <span key="c" className="font-mono tabular-nums">{mnum(r.metrics, "rigid_body_mode_count") ?? 0} (excluded)</span>],
                          ["Mass", r.massKg != null ? <span key="d" className="font-mono tabular-nums">{fmtNum(r.massKg, 4)} kg</span> : null],
                          ["Orthogonality error", mnum(r.metrics, "orthogonality_error") != null ? <span key="e" className="font-mono tabular-nums">{mnum(r.metrics, "orthogonality_error")!.toExponential(2)}</span> : null],
                          ["Eigen backward error", r.residual != null ? <span key="f" className="font-mono tabular-nums">{r.residual.toExponential(2)}</span> : null],
                          ["Mode shapes", <span key="g" className="text-[12.5px] text-studio-mute">Normalised; amplitudes have no physical magnitude</span>],
                        ]}
                      />
                ) : (
                    <Dl
                      items={[
                        [
                          "Max von Mises",
                          r.maxVonMisesMpa != null ? (
                            <span>
                              <span className="font-mono tabular-nums">{fmtNum(r.maxVonMisesMpa, 4)} MPa</span>{" "}
                              <span className="text-[12.5px] text-studio-mute">integration-point max (unaveraged)</span>
                            </span>
                          ) : null,
                        ],
                        ["Max displacement", r.maxDisplacementMm != null ? <span className="font-mono tabular-nums">{fmtNum(r.maxDisplacementMm, 4)} mm</span> : null],
                        [
                          "Min safety factor",
                          r.minSafetyFactor != null ? (
                            <span>
                              <span className="font-mono tabular-nums">{fmtNum(r.minSafetyFactor, 3)}</span> <span className="text-[12.5px] text-studio-mute">against yield</span>
                            </span>
                          ) : (
                            <span className="text-studio-mute">Not computed (no yield strength)</span>
                          ),
                        ],
                        ["Mass", r.massKg != null ? <span className="font-mono tabular-nums">{fmtNum(r.massKg, 4)} kg</span> : null],
                        ["Reaction force", vec(r.reactionForceN, "N")],
                        ["Applied force", vec(r.appliedForceN, "N")],
                        ["Equilibrium imbalance", imbalance != null ? <span className="font-mono tabular-nums">{imbalance.toExponential(2)} (relative)</span> : null],
                        ["Residual ‖Ku−f‖/‖f‖", r.residual != null ? <span className="font-mono tabular-nums">{r.residual.toExponential(2)}</span> : null],
                      ]}
                    />
                )}
                    <Dl
                      items={[
                        ["Mesh", <span key="m" className="font-mono text-[12px] tabular-nums">{fmtInt(r.nodeCount)} nodes · {fmtInt(r.elementCount)} {r.elementType}</span>],
                        ["Mesh quality", meshQuality(r.meshQuality)],
                        ["Material", x.material],
                        ["Solver", [job.solver, job.solverVersion].filter(Boolean).join(" ") || null],
                        ["Mesher", job.mesher],
                        ["Finished", <span key="f" className="font-mono text-[12px]">{fmtDate(job.finishedAt)}</span>],
                        [
                          "Input hash",
                          <code key="h" className="break-all font-mono text-[12.5px]">
                            sha256 {job.inputHash}
                          </code>,
                        ],
                      ]}
                    />
              </div>
            </details>
          </Section>
        );
      })}

      <Section title="Comparison" id="comparison" aside={<a href={`/api/results?projectId=${encodeURIComponent(id)}&format=csv`} className={act} download>Export CSV</a>}>
        {rows.length > 1 && (
          <div className="mb-10 grid gap-x-12 gap-y-10 lg:grid-cols-2">
            {statics.length > 0 && (
              <>
                <MetricByRevisionChart title="Max von Mises" metricLabel="Max von Mises" unit="MPa" points={statics.map((x) => point(x, x.r.maxVonMisesMpa))} note="Integration-point maximum, unaveraged" />
                <MetricByRevisionChart title="Max displacement" metricLabel="Max displacement" unit="mm" points={statics.map((x) => point(x, x.r.maxDisplacementMm))} />
              </>
            )}
            {has("THERMAL_STEADY") && <MetricByRevisionChart title="Max temperature" metricLabel="Max temperature" unit="°C" points={rows.filter((x) => x.type === "THERMAL_STEADY").map((x) => point(x, mnum(x.r.metrics, "max_temperature_c")))} />}
            {has("MODAL") && <MetricByRevisionChart title="First natural frequency" metricLabel="First natural frequency" unit="Hz" points={rows.filter((x) => x.type === "MODAL").map((x) => point(x, mnum(x.r.metrics, "first_frequency_hz")))} note="Rigid-body modes excluded" />}
          </div>
        )}
        <div className={tbl.wrap}>
          <table className={`${tbl.table} ${tbl.pin}`}>
            <caption className="sr-only">Solved jobs by revision</caption>
            <thead>
              <tr>
                <th className={tbl.th}>Study</th>
                <th className={tbl.th}>Revision</th>
                <th className={tbl.th}>Material</th>
                {other && <th className={tbl.th}>Thermal or modal</th>}
                <th className={`${tbl.th} text-right`}>σvm, MPa</th>
                <th className={`${tbl.th} text-right`} title="Change in max von Mises against the previous job of the same study">Change</th>
                <th className={`${tbl.th} text-right`}>δ, mm</th>
                <th className={`${tbl.th} text-right`}>Min SF</th>
                <th className={`${tbl.th} text-right`}>Mass, kg</th>
                <th className={`${tbl.th} text-right`}>Nodes</th>
                <th className={`${tbl.th} text-right`}>Elements</th>
                <th className={`${tbl.th} text-right`}>Residual</th>
                <th className={tbl.th}>Criteria</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => {
                const pass = x.r.criteriaEvaluation.filter((c) => c.status === "PASSED").length;
                const fail = x.r.criteriaEvaluation.filter((c) => c.status === "FAILED").length;
                const all = x.r.criteriaEvaluation.length;
                return (
                  <tr key={x.job.id}>
                    <td className={`${tbl.td} min-w-36`}><a href={`#job-${x.job.id}`} className={act}>{x.job.study.name}</a><span className="mt-0.5 block text-[12.5px] text-studio-mute">{STUDY_TYPE_LABELS[x.type]?.short ?? x.type}</span></td>
                    <td className={`${tbl.td} whitespace-nowrap`}><span className="font-mono text-[12.5px]">R{x.revision}</span><span className="mt-0.5 block text-[12.5px] text-studio-mute">{x.modelName}</span></td>
                    <td className={tbl.td}>{x.material ?? "—"}</td>
                    {other && <td className={`${tbl.td} font-mono text-[12.5px]`}>{keyResult(x.type, x.r.metrics) ?? "—"}</td>}
                    <td className={num}>{fmtNum(x.r.maxVonMisesMpa, 4)}</td>
                    <td className={num}>{deltas.get(x.job.id) ?? "—"}</td>
                    <td className={num}>{fmtNum(x.r.maxDisplacementMm, 4)}</td>
                    <td className={num}>{fmtNum(x.r.minSafetyFactor, 3)}</td>
                    <td className={num}>{fmtNum(x.r.massKg, 4)}</td>
                    <td className={num}>{fmtInt(x.r.nodeCount)}</td>
                    <td className={num}>{fmtInt(x.r.elementCount)}</td>
                    <td className={num}>{x.r.residual != null ? x.r.residual.toExponential(2) : "—"}</td>
                    <td className={`${tbl.td} whitespace-nowrap`}>{all === 0 ? "None" : fail > 0 ? <StatusBadge status="FAILED" label={`${fail} of ${all} failed`} /> : pass === all ? <StatusBadge status="PASSED" label={`${pass} of ${all}`} /> : <StatusBadge status="NOT_EVALUATED" label={`${pass} of ${all}`} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
      {limitations}
    </Body>
  );
}
