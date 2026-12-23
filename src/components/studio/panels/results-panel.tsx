"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { StatusBadge } from "@/components/ui/status";
import type { JobDTO, ResultDTO } from "@/lib/models/dto";
import { ncsrAnalysis, type NcsrField } from "@/lib/ncsr";
import { metricLabel, STUDY_TYPE_LABELS } from "@/lib/simulation/config";
import { limitationsFor } from "@/lib/simulation/limitations";
import { fmtDate, fmtNum } from "@/lib/models/types";
import { COLORMAP_NAME } from "../viewer/colormap";
import { availableFields, modesOf, type FieldValues } from "../viewer/fields";
import { formatProbe } from "../viewer/result-scene";
import type { ProbeHit, ResultFieldKey } from "../viewer/types";
import { Explain, KV, More, PanelSection, Range, Toggle, studioInput } from "../ui";
import type { StudioRequirement, StudioStudy } from "../data";
import { StudySummary } from "./study-summary";

export type ResultControls = { fieldKey: ResultFieldKey; bands: number | null; scaleT: number; ghost: boolean; modeIndex: number; animate: boolean };

export type ResultsPage = "contour" | "values" | "criteria" | "inputs";

export function Limitations({ className, type }: { className?: string; type?: string | null }) {
  return (
    <More tone="warn" className={className} summary={<>Simulation only. <strong className="font-medium">Not a safety certification.</strong></>}>
      <p role="note">{limitationsFor(type)} Physical testing and professional review are required for safety-critical use.</p>
    </More>
  );
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const arr = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : []);
const W = (v: number | null, d = 4) => (v == null ? "—" : `${fmtNum(v, d)} W`);

type HeatRow = { id: string | null; label: string; type: string; heatInW: number };
function heatRows(r: ResultDTO): HeatRow[] {
  const rows = r.metrics.heat_flow_by_bc_w;
  return Array.isArray(rows)
    ? rows.filter((x): x is HeatRow => !!x && typeof x === "object" && typeof (x as HeatRow).heatInW === "number")
    : [];
}

export function ResultsPanel({
  jobs,
  studies,
  jobId,
  onSelectJob,
  field,
  fieldState,
  values,
  controls,
  setControls,
  autoScale,
  probe,
  requirements,
  projectMember,
  onScreenshot,
  page,
}: {
  jobs: { job: JobDTO; study: StudioStudy; revision: number }[];
  studies: StudioStudy[];
  jobId: string | null;
  onSelectJob: (id: string) => void;
  field: NcsrField | null;
  fieldState: { status: "idle" | "loading" | "ready" | "error"; message?: string };
  values: FieldValues | null;
  controls: ResultControls;
  setControls: (c: Partial<ResultControls>) => void;
  autoScale: { auto: number; maxU: number; diag: number } | null;
  probe: ProbeHit | null;
  requirements: StudioRequirement[];
  projectMember: boolean;
  onScreenshot: () => void;
  page: ResultsPage;
}) {
  const sel = jobs.find((j) => j.job.id === jobId) ?? null;
  const r = sel?.job.result ?? null;
  const [snapshot, setSnapshot] = useState<Record<string, unknown> | null>(null);
  const [snapErr, setSnapErr] = useState<string | null>(null);

  useEffect(() => {
    setSnapshot(null);
    setSnapErr(null);
    if (!jobId) return;
    const ctrl = new AbortController();
    fetch(`/api/jobs/${jobId}?snapshot=1`, { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((j) => setSnapshot(j.inputSnapshot ?? null))
      .catch((e) => {
        if (!ctrl.signal.aborted) setSnapErr(`Inputs could not be loaded (${e.message}).`);
      });
    return () => ctrl.abort();
  }, [jobId]);

  if (jobs.length === 0) {
    const running = studies.some((s) => s.jobs.some((j) => j.status === "QUEUED" || j.status === "RUNNING"));
    return (
      <div className="px-5 py-5 space-y-3">
        <Explain>
          {running ? "A job is queued or running. See Simulate." : "No completed simulation yet."}
        </Explain>
      </div>
    );
  }

  const type = sel?.study.type ?? "STATIC_STRUCTURAL";
  const fieldType = field ? ncsrAnalysis(field.header) : null;
  const scale = autoScale ? controls.scaleT * autoScale.auto : 0;
  const snapMaterial = snapshot?.material as { name: string; youngsModulusMpa?: number; poissonRatio?: number; densityKgM3?: number; yieldStrengthMpa?: number | null; source?: string; thermalConductivityWmK?: number | null } | undefined;
  const snapRev = snapshot?.revision as { revision?: number; sourceFormat?: string; sourceFileSha256?: string } | undefined;
  const reqCode = (id?: string | null) => requirements.find((x) => x.id === id)?.code;
  const modes = modesOf(field);
  const m = r?.metrics ?? {};
  const mode = modes.find((x) => x.index === controls.modeIndex) ?? modes[0] ?? null;

  return (
    <>
      <div className="px-5 pt-4 pb-2 border-b border-studio-line space-y-1">
        <div>
          <label className="sr-only" htmlFor="res-job">Result</label>
          <select id="res-job" className={studioInput} value={jobId ?? ""} onChange={(e) => onSelectJob(e.target.value)}>
            {jobs.map(({ job, study, revision }) => (
              <option key={job.id} value={job.id}>
                {study.name} · {STUDY_TYPE_LABELS[study.type]?.short ?? study.type} · R{revision} · {fmtDate(job.finishedAt)}
              </option>
            ))}
          </select>
          <p className="mt-2 text-[12.5px] text-studio-mute">{STUDY_TYPE_LABELS[type]?.physics}</p>
        </div>
        <Limitations type={type} />
      </div>

      {page === "contour" && type === "MODAL" && field && modes.length > 0 && (
        <PanelSection title="Natural frequencies" aside="mass x/y/z">
          <div role="radiogroup" aria-label="Mode shape to display" className="-mx-2.5">
            {modes.map((x) => {
              const on = x.index === mode?.index;
              return (
                <button
                  key={x.index}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setControls({ modeIndex: x.index })}
                  className={cn("w-full grid grid-cols-[2rem_1fr_auto] items-center gap-2 h-9 max-md:h-11 px-2.5 rounded-[10px] text-left text-[13px] transition-colors", on ? "bg-studio-cyan text-studio-bg" : "text-studio-text hover:bg-studio-text/[0.07]")}
                >
                  <span className="font-mono text-[12px]">#{x.index}</span>
                  <span className="font-mono">{fmtNum(x.frequencyHz, 5)} Hz</span>
                  <span className="font-mono text-[12px] opacity-70" title="Effective mass fraction x / y / z">
                    {x.effectiveMassFraction ? x.effectiveMassFraction.map((v) => `${(100 * v).toFixed(0)}`).join("/") + " %" : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {(field.header.rigidBodyModes?.length ?? 0) > 0 && (
            <More summary="Rigid-body modes excluded"><p>
              {field.header.rigidBodyModes!.length} rigid-body mode(s) found at{" "}
              <span className="font-mono">{field.header.rigidBodyModes!.map((x) => fmtNum(x.frequencyHz, 2)).join(", ")} Hz</span> (numerically zero: the part is not fully restrained) — reported here and excluded from the elastic modes above.
            </p></More>
          )}
          {field.header.frequencyShiftHz ? (
            <p className="mt-2 text-[12px] text-warn">Computed with a frequency shift of {fmtNum(field.header.frequencyShiftHz)} Hz: these are the modes nearest the shift, not necessarily the lowest.</p>
          ) : null}
        </PanelSection>
      )}

      {page === "contour" && <PanelSection title={type === "MODAL" ? "Mode shape" : "Contour"}>
        {fieldState.status === "loading" && <p className="text-[12.5px] text-studio-mute">Loading result field…</p>}
        {fieldState.status === "error" && <p role="alert" className="text-[12.5px] text-bad">{fieldState.message}</p>}
        {!r?.fieldFileId && <p className="text-[12.5px] text-studio-mute">No contour was stored for this job. See Values.</p>}
        {field && values && (
          <div className="space-y-3">
            {fieldType === "MODAL" && (
              <More summary="Normalised shape, no physical magnitude">
                <p>The largest displacement is set to 1. The shape shows the pattern of motion at {mode ? `${fmtNum(mode.frequencyHz, 5)} Hz` : "this frequency"}, not a deflection in mm.</p>
              </More>
            )}
            <select aria-label="Result field" className={studioInput} value={controls.fieldKey} onChange={(e) => setControls({ fieldKey: e.target.value as ResultFieldKey })}>
              {availableFields(field).map((o) => (
                <option key={o.key} value={o.key}>{o.label}</option>
              ))}
            </select>
            <div className="flex items-center justify-between gap-2">
              <Toggle label="Bands" checked={controls.bands != null} onChange={(v) => setControls({ bands: v ? 10 : null })} />
              {controls.bands != null && (
                <select aria-label="Number of bands" className={cn(studioInput, "w-20")} value={controls.bands} onChange={(e) => setControls({ bands: Number(e.target.value) })}>
                  {[5, 8, 10, 12, 16].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              )}
            </div>
            {fieldType === "MODAL" && field.displacement && autoScale && (
              <>
                <Toggle label="Animate" checked={controls.animate} onChange={(v) => setControls({ animate: v })} hint="Oscillates the shape; static max-amplitude view when off or with reduced motion" />
                <Range label="Amplitude" value={controls.scaleT} min={0} max={3} step={0.01} onChange={(v) => setControls({ scaleT: v })} display={controls.scaleT === 0 ? "0 (undeformed)" : `${fmtNum(controls.scaleT * 5, 3)} % of model size`} />
                <Toggle label="Undeformed outline" checked={controls.ghost} onChange={(v) => setControls({ ghost: v })} />
              </>
            )}
            {fieldType === "STATIC_STRUCTURAL" && field.displacement && autoScale && (
              <>
                <Range
                  label="Deformation"
                  value={controls.scaleT}
                  min={0}
                  max={3}
                  step={0.01}
                  onChange={(v) => setControls({ scaleT: v })}
                  display={controls.scaleT === 0 ? "0 (undeformed)" : `×${fmtNum(scale, 3)}`}
                />
                <div className="flex gap-1.5">
                  <button type="button" className="flex-1 h-[34px] max-md:h-11 px-2 rounded-full text-[12.5px] bg-studio-text/[0.07] text-studio-text hover:bg-studio-text/[0.14] disabled:opacity-40" onClick={() => setControls({ scaleT: 0 })}>Undeformed</button>
                  <button type="button" className="flex-1 h-[34px] max-md:h-11 px-2 rounded-full text-[12.5px] bg-studio-text/[0.07] text-studio-text hover:bg-studio-text/[0.14] disabled:opacity-40" disabled={!autoScale.auto} onClick={() => setControls({ scaleT: autoScale.auto ? 1 / autoScale.auto : 0 })}>True ×1</button>
                  <button type="button" className="flex-1 h-[34px] max-md:h-11 px-2 rounded-full text-[12.5px] bg-studio-text/[0.07] text-studio-text hover:bg-studio-text/[0.14] disabled:opacity-40" onClick={() => setControls({ scaleT: 1 })}>Auto ×{fmtNum(autoScale.auto, 3)}</button>
                </div>
                <Toggle label="Undeformed outline" checked={controls.ghost} onChange={(v) => setControls({ ghost: v })} />
                {scale !== 0 && Math.abs(scale - 1) > 1e-6 && <p className="text-[12.5px] text-warn">Exaggerated. Largest is {fmtNum(autoScale.maxU, 3)} mm.</p>}
              </>
            )}
            <More summary="How to read this field"><p>
              Colour map: {COLORMAP_NAME} (perceptually uniform, readable with colour-vision deficiency).{" "}
              {fieldType === "THERMAL_STEADY"
                ? "Temperatures are nodal solver values; heat flux q = −k∇T is averaged from element nodes, so its contour maximum is below the integration-point maximum."
                : fieldType === "MODAL"
                  ? "Colours show the normalised mode-shape displacement."
                  : "Contours show nodal-averaged values on the solved surface mesh."}
            </p></More>
          </div>
        )}
      </PanelSection>}

      {page === "contour" && <PanelSection title="Probe">
        {!field ? (
          <p className="text-[12.5px] text-studio-mute">No field loaded.</p>
        ) : !probe ? (
          <p className="text-[12.5px] text-studio-mute">Click the model.</p>
        ) : (
          <KV
            rows={[
              ["Node", `#${probe.node}`],
              ["Position (src)", probe.source.map((v) => v.toFixed(2)).join(", ") + " mm"],
              ...((fieldType === "THERMAL_STEADY"
                ? [
                    ["Temperature", probe.values.temperature != null ? `${formatProbe(probe.values.temperature)} °C` : "—"],
                    ["|q|", probe.values.q_mag != null ? `${formatProbe(probe.values.q_mag)} W/m²` : "—"],
                    ["qX, qY, qZ", probe.values.qx != null ? `${formatProbe(probe.values.qx)}, ${formatProbe(probe.values.qy)}, ${formatProbe(probe.values.qz)} W/m²` : "—"],
                  ]
                : fieldType === "MODAL"
                  ? [
                      ["Mode", mode ? `#${mode.index} · ${fmtNum(mode.frequencyHz, 5)} Hz` : "—"],
                      ["|φ| (normalised)", formatProbe(probe.values.u_mag)],
                      ["φX, φY, φZ", probe.values.ux != null ? `${formatProbe(probe.values.ux)}, ${formatProbe(probe.values.uy)}, ${formatProbe(probe.values.uz)}` : "—"],
                    ]
                  : [
                      ["von Mises", probe.values.von_mises != null ? `${formatProbe(probe.values.von_mises)} MPa` : "—"],
                      ["|u|", probe.values.u_mag != null ? `${formatProbe(probe.values.u_mag)} mm` : "—"],
                      ["uX, uY, uZ", probe.values.ux != null ? `${formatProbe(probe.values.ux)}, ${formatProbe(probe.values.uy)}, ${formatProbe(probe.values.uz)} mm` : "—"],
                    ]) as [string, string][]),
            ]}
          />
        )}
      </PanelSection>}

      {page === "values" && r && sel && type === "THERMAL_STEADY" && (
        <>
          <PanelSection title="Thermal summary">
            <KV
              rows={[
                ["Max temperature", num(m.max_temperature_c) != null ? `${fmtNum(num(m.max_temperature_c), 5)} °C` : "—"],
                ["Min temperature", num(m.min_temperature_c) != null ? `${fmtNum(num(m.min_temperature_c), 5)} °C` : "—"],
                ["Max |q| (integration point)", num(m.max_heat_flux_w_m2) != null ? `${fmtNum(num(m.max_heat_flux_w_m2), 4)} W/m²` : "—"],
                ["Max |q| (nodal average)", num(m.max_heat_flux_nodal_avg_w_m2) != null ? `${fmtNum(num(m.max_heat_flux_nodal_avg_w_m2), 4)} W/m²` : "—"],
                ["Conductivity k", num(m.thermal_conductivity_w_mk) != null ? `${fmtNum(num(m.thermal_conductivity_w_mk))} W/m·K` : "—"],
              ]}
            />
          </PanelSection>
          <PanelSection title="Energy balance" aside={num(m.energy_imbalance_rel) != null ? `imbalance ${num(m.energy_imbalance_rel)!.toExponential(1)}` : undefined}>
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-[12.5px] text-studio-mute">
                  <th className="font-normal py-1 pr-2">Boundary condition</th>
                  <th className="font-normal py-1 text-right">Heat into body</th>
                </tr>
              </thead>
              <tbody>
                {heatRows(r).map((h, i) => (
                  <tr key={i} className="border-t border-studio-line">
                    <td className="py-1.5 pr-2 text-studio-text">
                      {h.label} <span className="font-mono text-[12px] text-studio-mute">{h.type}</span>
                    </td>
                    <td className={cn("py-1.5 text-right font-mono", h.heatInW >= 0 ? "text-studio-text" : "text-studio-text")}>{h.heatInW >= 0 ? "+" : ""}{fmtNum(h.heatInW, 4)} W</td>
                  </tr>
                ))}
                <tr className="border-t border-studio-line">
                  <td className="py-1.5 pr-2 text-studio-mute">Heat in / heat out</td>
                  <td className="py-1.5 text-right font-mono text-studio-text">{W(num(m.heat_in_w))} / {W(num(m.heat_out_w))}</td>
                </tr>
              </tbody>
            </table>
            <More summary="Sign and balance"><p>Positive = heat entering the solid; negative = heat leaving (convection, or a fixed-temperature face acting as a sink). At steady state the sum is zero; the solver checks the relative imbalance against 1e-6.</p></More>
          </PanelSection>
        </>
      )}

      {page === "values" && r && sel && type === "MODAL" && (
        <PanelSection title="Modal summary">
          <KV
            rows={[
              ["First natural frequency", num(m.first_frequency_hz) != null ? `${fmtNum(num(m.first_frequency_hz), 5)} Hz` : "— (not evaluated: frequency shift)"],
              ["Elastic modes computed", String(arr(m.frequencies_hz).length)],
              ["Rigid-body modes (excluded)", String(num(m.rigid_body_mode_count) ?? 0)],
              ["Total mass", r.massKg != null ? `${fmtNum(r.massKg, 4)} kg` : "—"],
              ["Σ effective mass x/y/z", arr(m.cumulative_effective_mass_fraction).map((v) => `${(100 * v).toFixed(1)} %`).join(" / ") || "—"],
              ["M-orthogonality error", num(m.orthogonality_error) != null ? num(m.orthogonality_error)!.toExponential(2) : "—"],
            ]}
          />
          <More summary="Effective mass"><p>Effective modal mass shows how strongly each mode responds to base excitation in x / y / z; a low cumulative fraction means more modes would be needed to represent that direction.</p></More>
        </PanelSection>
      )}

      {page === "values" && r && sel && (
        <PanelSection title={type === "STATIC_STRUCTURAL" ? "Solver summary" : "Solver & mesh"}>
          <KV
            rows={[
              ...((type === "STATIC_STRUCTURAL"
                ? [
                    ["Max von Mises", r.maxVonMisesMpa != null ? `${fmtNum(r.maxVonMisesMpa, 4)} MPa` : "—"],
                    ["Max displacement", r.maxDisplacementMm != null ? `${fmtNum(r.maxDisplacementMm, 4)} mm` : "—"],
                    ["Min safety factor (yield)", r.minSafetyFactor != null ? fmtNum(r.minSafetyFactor, 3) : "—"],
                    ["Reaction Σ [N]", r.reactionForceN ? r.reactionForceN.map((v) => fmtNum(v, 4)).join(", ") : "—"],
                    ["Applied Σ [N]", r.appliedForceN ? r.appliedForceN.map((v) => fmtNum(v, 4)).join(", ") : "—"],
                    ["Residual ‖Ku−f‖/‖f‖", r.residual != null ? r.residual.toExponential(2) : "—"],
                    ["Mass", r.massKg != null ? `${fmtNum(r.massKg, 4)} kg` : "—"],
                  ]
                : type === "THERMAL_STEADY"
                  ? [["Residual ‖KT−f‖/‖f‖", r.residual != null ? r.residual.toExponential(2) : "—"]]
                  : [["Eigen backward error", r.residual != null ? r.residual.toExponential(2) : "—"]]) as [string, string][]),
              ["Mesh", `${fmtNum(r.nodeCount, 6)} nodes · ${fmtNum(r.elementCount, 6)} ${r.elementType}`],
              ...(r.meshQuality ? (Object.entries(r.meshQuality).map(([k, v]) => [`Mesh ${k}`, typeof v === "number" ? fmtNum(v, 4) : String(v)]) as [string, string][]) : []),
              ["Solver", [sel.job.solver, sel.job.solverVersion].filter(Boolean).join(" ") || "—"],
              ["Mesher", sel.job.mesher ?? "—"],
              ["Started", fmtDate(sel.job.startedAt)],
              ["Finished", fmtDate(sel.job.finishedAt)],
            ]}
          />
          {type === "STATIC_STRUCTURAL" && (
            <More summary="Averaged or unaveraged"><p>
              Max von Mises is the <strong className="font-medium text-studio-text">unaveraged element integration-point maximum</strong>. The contour shows nodal-averaged values, so its maximum ({values?.key === "von_mises" ? `${formatProbe(values.max)} MPa` : "see von Mises field"}) is normally lower.
            </p></More>
          )}
          {type === "MODAL" && <More summary="Formulation"><p>Frequencies f = √λ / 2π from the generalized eigenproblem Kφ = λMφ in mm · N · tonne · s units.</p></More>}
          <p className="mt-2 font-mono text-[12px] text-studio-mute break-all">Input hash {sel.job.inputHash}</p>
        </PanelSection>
      )}

      {page === "criteria" && r && (
        <PanelSection title="Acceptance criteria" aside={r.criteriaEvaluation.length ? `${r.criteriaEvaluation.filter((c) => c.status === "PASSED").length}/${r.criteriaEvaluation.length} passed` : undefined}>
          {r.criteriaEvaluation.length === 0 ? (
            <p className="text-[12.5px] text-studio-mute">No criteria were defined for this study.</p>
          ) : (
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-[12.5px] text-studio-mute">
                  <th className="font-normal py-1 pr-2">Criterion</th>
                  <th className="font-normal py-1 pr-2 text-right">Value</th>
                  <th className="font-normal py-1 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {r.criteriaEvaluation.map((c, i) => (
                  <tr key={i} className="border-t border-studio-line align-top">
                    <td className="py-1.5 pr-2 text-studio-text">
                      {metricLabel(c.metric).label}{" "}
                      <span className="font-mono text-studio-mute">
                        {c.comparator} {fmtNum(c.threshold)} {c.unit}
                      </span>
                      {reqCode(c.requirementId) && <span className="block text-[12px] text-studio-mute">{reqCode(c.requirementId)}</span>}
                    </td>
                    <td className="py-1.5 pr-2 text-right font-mono text-studio-text">{fmtNum(c.value, 4)}</td>
                    <td className="py-1.5 text-right"><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </PanelSection>
      )}

      {page === "inputs" && sel && (
        <PanelSection title="Submitted inputs" aside="locked">
          {snapErr && <p className="text-[12.5px] text-bad">{snapErr}</p>}
          {!snapshot && !snapErr && <p className="text-[12.5px] text-studio-mute">Loading…</p>}
          {snapshot && (
            <StudySummary
              type={type}
              config={snapshot.config}
              criteria={snapshot.criteria}
              material={snapMaterial ? { ...snapMaterial, thermalConductivity: snapMaterial.thermalConductivityWmK } : null}
              requirements={requirements}
              extra={[
                ["Revision", snapRev?.revision != null ? `R${snapRev.revision} · ${snapRev.sourceFormat ?? ""}` : "—"],
                ["Source sha256", snapRev?.sourceFileSha256 ?? "—"],
                ["Submitted", fmtDate(typeof snapshot.submittedAt === "string" ? snapshot.submittedAt : null)],
              ]}
            />
          )}
        </PanelSection>
      )}

      {page === "values" && sel && (
        <PanelSection title="Export">
          <div className="flex flex-col border-t border-studio-line text-[13px] [&>*]:flex [&>*]:items-center [&>*]:min-h-11 [&>*]:border-b [&>*]:border-studio-line [&>*]:w-full">
            <button type="button" onClick={onScreenshot} className="gap-2.5 text-studio-text hover:text-studio-cyan">
              <Download className="size-3.5" aria-hidden /> Viewport image (PNG)
            </button>
            <a href={`/api/results/${sel.job.id}/csv?kind=summary`} className="gap-2.5 text-studio-text hover:text-studio-cyan">
              <Download className="size-3.5" aria-hidden /> Result summary (CSV)
            </a>
            {r?.fieldFileId && (
              <a href={`/api/results/${sel.job.id}/csv?kind=nodal`} className="gap-2.5 text-studio-text hover:text-studio-cyan">
                <Download className="size-3.5" aria-hidden /> Nodal field data (CSV)
              </a>
            )}
            {sel.study.projectId && projectMember && (
              <Link href={`/app/projects/${sel.study.projectId}/results`} className="text-studio-mute hover:text-studio-text">
                Results Centre and PDF reports
              </Link>
            )}
          </div>
        </PanelSection>
      )}
    </>
  );
}
