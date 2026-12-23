import type { PublicResult } from "@/components/site/data";
import { SolverDisclaimer } from "@/components/site/primitives";

const fmt = (v: number, digits = 3) => (Math.abs(v) >= 1000 ? v.toLocaleString("en-GB", { maximumFractionDigits: 0 }) : Number(v.toPrecision(digits)).toString());

export function metricsFrom(r: PublicResult) {
  const rows: { label: string; value: string; unit?: string; note?: string }[] = [];
  const m = (k: string) => (typeof r.metrics[k] === "number" && Number.isFinite(r.metrics[k]) ? (r.metrics[k] as number) : null);
  if (r.studyType === "THERMAL_STEADY") {
    if (m("max_temperature_c") != null) rows.push({ label: "Max temperature (steady state)", value: fmt(m("max_temperature_c")!, 4), unit: "°C" });
    if (m("min_temperature_c") != null) rows.push({ label: "Min temperature", value: fmt(m("min_temperature_c")!, 4), unit: "°C" });
    if (m("max_heat_flux_w_m2") != null) rows.push({ label: "Max heat flux", value: fmt(m("max_heat_flux_w_m2")!), unit: "W/m²", note: "Element integration-point maximum (unaveraged)" });
    if (m("heat_in_w") != null) rows.push({ label: "Heat through the part", value: fmt(m("heat_in_w")!), unit: "W", note: m("energy_imbalance_rel") != null ? `Energy balance closes to ${m("energy_imbalance_rel")!.toExponential(1)} (relative)` : undefined });
  } else if (r.studyType === "MODAL") {
    const f = Array.isArray(r.metrics.frequencies_hz) ? (r.metrics.frequencies_hz as number[]) : [];
    if (m("first_frequency_hz") != null) rows.push({ label: "First natural frequency", value: fmt(m("first_frequency_hz")!, 4), unit: "Hz", note: "Undamped; boundary conditions idealised" });
    if (f.length > 1) rows.push({ label: `Modes 2–${f.length}`, value: f.slice(1).map((x) => fmt(x, 4)).join(", "), unit: "Hz" });
  }
  if (r.maxVonMisesMpa != null) rows.push({ label: "Max von Mises stress", value: fmt(r.maxVonMisesMpa), unit: "MPa", note: "Element integration-point maximum (unaveraged)" });
  if (r.maxDisplacementMm != null) rows.push({ label: "Max displacement", value: fmt(r.maxDisplacementMm), unit: "mm" });
  if (r.minSafetyFactor != null) rows.push({ label: "Min. safety factor vs yield", value: fmt(r.minSafetyFactor), note: "From solver post-processing; material data are indicative handbook values" });
  rows.push({ label: "Nodes", value: r.nodeCount.toLocaleString("en-GB") });
  rows.push({ label: "Elements", value: r.elementCount.toLocaleString("en-GB"), unit: r.elementType });
  if (r.massKg != null) rows.push({ label: "Mass", value: fmt(r.massKg), unit: "kg" });
  if (r.residual != null) rows.push({ label: r.studyType === "MODAL" ? "Eigen-solution backward error" : r.studyType === "THERMAL_STEADY" ? "Solve residual ‖KT−f‖/‖f‖" : "Solve residual ‖Ku−f‖/‖f‖", value: r.residual.toExponential(2) });
  if (r.meshQuality?.minSICN != null) rows.push({ label: "Mesh quality (min SICN)", value: fmt(r.meshQuality.minSICN, 2) });
  return rows;
}

/** The full solver record as rows, for a disclosure. */
export function SolverRecord({ result }: { result: PublicResult }) {
  const rows: [string, string, string?][] = metricsFrom(result).map((m) => [m.label, `${m.value}${m.unit ? ` ${m.unit}` : ""}`, m.note]);
  rows.push(["Study", `${result.studyName} (revision ${result.revision})`]);
  if (result.materialName) rows.push(["Material", `${result.materialName} (indicative handbook values)`]);
  if (result.solver) rows.push(["Solver", `${result.solver}${result.solverVersion ? ` ${result.solverVersion}` : ""}`]);
  if (result.mesher) rows.push(["Mesher", result.mesher]);
  if (result.appliedForceN) rows.push(["Applied load", `[${result.appliedForceN.map((v) => fmt(v)).join(", ")}] N`]);
  if (result.finishedAt) rows.push(["Solved", `${new Date(result.finishedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC`]);
  return (
    <>
      <dl>{rows.map(([k, v, note]) => <div key={k} className="grid gap-x-4 border-t border-line py-2.5 text-[15px] sm:grid-cols-[14rem_1fr]"><dt className="text-mist">{k}</dt><dd className="min-w-0 break-words font-mono text-[14px] text-ink">{v}{note && <span className="block font-sans text-[13px] text-mist">{note}</span>}</dd></div>)}</dl>
      <SolverDisclaimer className="mt-4" />
    </>
  );
}
