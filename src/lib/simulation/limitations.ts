/**
 * Limitations statements per analysis type (client-safe). Shown with every result: Studio RESULTS,
 * results API, Results Centre, CSV exports and PDF reports.
 */

export const STATIC_LIMITATIONS =
  "Linear-elastic, small-strain static analysis with idealised boundary conditions and handbook material data. Results depend on mesh, loads and supports as modelled.";

export const THERMAL_LIMITATIONS =
  "Steady-state heat conduction only: no transient warm-up, constant isotropic thermal conductivity (handbook value), no radiation, no contact/interface resistance, and idealised, uniform film coefficients h that are user inputs rather than computed from the airflow. Faces without a boundary condition are perfectly insulated.";

export const MODAL_LIMITATIONS =
  "Linear, undamped, small-vibration modal analysis. Natural frequencies are sensitive to how supports are idealised (a FIXED face is perfectly rigid; real clamps are softer, so real frequencies are usually lower), to material data and to mesh. Mode-shape amplitudes are normalised and carry no physical magnitude; no stresses or response levels follow from a modal analysis alone.";

export const NOT_CERTIFICATION = "This is not a safety certification; physical testing and professional review are required for safety-critical use.";

export function limitationsFor(type: string | null | undefined): string {
  if (type === "THERMAL_STEADY") return THERMAL_LIMITATIONS;
  if (type === "MODAL") return MODAL_LIMITATIONS;
  return STATIC_LIMITATIONS;
}

/** Analysis type of a job from its immutable input snapshot (absent → static structural, as before). */
export function snapshotType(snapshot: unknown): string {
  const t = (snapshot as { study?: { type?: unknown } } | null)?.study?.type;
  return typeof t === "string" ? t : "STATIC_STRUCTURAL";
}
