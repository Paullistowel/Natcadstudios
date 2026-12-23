/**
 * One-line headline values of a stored solver result, per study type (client-safe). Values come only
 * from simulation_results columns / metrics — never typed in.
 */
type ResultLike = { maxVonMisesMpa?: number | null; maxDisplacementMm?: number | null; metrics?: unknown };

const p4 = (v: number) => v.toPrecision(4);

export function resultHeadline(type: string, r: ResultLike | null | undefined): { primary: string | null; secondary: string | null } {
  if (!r) return { primary: null, secondary: null };
  const m = (r.metrics && typeof r.metrics === "object" ? r.metrics : {}) as Record<string, unknown>;
  const n = (k: string) => (typeof m[k] === "number" && Number.isFinite(m[k]) ? (m[k] as number) : null);
  if (type === "THERMAL_STEADY") {
    const tmax = n("max_temperature_c");
    const tmin = n("min_temperature_c");
    return { primary: tmax != null ? `Tmax ${p4(tmax)} °C` : null, secondary: tmin != null ? `Tmin ${p4(tmin)} °C` : null };
  }
  if (type === "MODAL") {
    const f = Array.isArray(m.frequencies_hz) ? (m.frequencies_hz as number[]) : [];
    const f1 = n("first_frequency_hz");
    return {
      primary: f1 != null ? `f1 ${p4(f1)} Hz` : f.length ? `f ${p4(f[0])} Hz (shifted)` : null,
      secondary: f.length > 1 ? `${f.length} modes to ${p4(f[f.length - 1])} Hz` : null,
    };
  }
  return {
    primary: r.maxVonMisesMpa != null ? `σvm ${p4(r.maxVonMisesMpa)} MPa` : null,
    secondary: r.maxDisplacementMm != null ? `δ ${p4(r.maxDisplacementMm)} mm` : null,
  };
}
