import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { clientIp, handle, jsonError } from "@/lib/http";
import { parseNcsr, displacementMagnitude, ncsrAnalysis, ncsrArray } from "@/lib/ncsr";
import { csvRow, readFieldFile, requireSucceededResult } from "@/lib/simulation/results";
import { limitationsFor, NOT_CERTIFICATION } from "@/lib/simulation/limitations";
import { resultDTO } from "@/lib/models/dto";

type Ctx = { params: Promise<{ jobId: string }> };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * GET /api/results/[jobId]/csv?kind=summary|nodal
 *  summary — scalar results, criteria evaluation and traceability fields (per study type).
 *  nodal   — NCSR surface nodes, x,y,z (source frame, mm) plus the analysis' nodal fields:
 *            static  ux,uy,uz,|u| (mm), von Mises (MPa, nodal-averaged)
 *            thermal temperature (°C), qx,qy,qz,|q| (W/m², nodal-averaged)
 *            modal   one φx,φy,φz triple per mode (normalised, dimensionless)
 */
export const GET = handle(async (req: Request, ctx: Ctx) => {
  const { jobId } = await ctx.params;
  const user = await getCurrentUser();
  const { job, result } = await requireSucceededResult(user, jobId);
  const kind = new URL(req.url).searchParams.get("kind") === "nodal" ? "nodal" : "summary";
  const r = resultDTO(result);
  const type = job.study.type;
  const m = r.metrics;
  const snap = (job.inputSnapshot ?? {}) as { revision?: { revision?: number; modelId?: string }; material?: { name?: string } };
  let body: string;

  if (kind === "summary") {
    const typed: string[] = [];
    if (type === "THERMAL_STEADY") {
      typed.push(
        csvRow(["max_temperature", num(m.max_temperature_c), "degC"]),
        csvRow(["min_temperature", num(m.min_temperature_c), "degC"]),
        csvRow(["max_heat_flux_integration_point", num(m.max_heat_flux_w_m2), "W/m2"]),
        csvRow(["max_heat_flux_nodal_avg", num(m.max_heat_flux_nodal_avg_w_m2), "W/m2"]),
        csvRow(["heat_in", num(m.heat_in_w), "W"]),
        csvRow(["heat_out", num(m.heat_out_w), "W"]),
        csvRow(["energy_imbalance", num(m.energy_imbalance_rel), "relative"]),
        ...(Array.isArray(m.heat_flow_by_bc_w) ? (m.heat_flow_by_bc_w as { label?: string; type?: string; heatInW?: number }[]) : []).map((h) =>
          csvRow([`heat_into_body:${h.type}:${h.label}`, num(h.heatInW), "W"]),
        ),
        csvRow(["residual", r.residual, "||KT-f||/||f||"]),
      );
    } else if (type === "MODAL") {
      const freqs = Array.isArray(m.frequencies_hz) ? (m.frequencies_hz as number[]) : [];
      const eff = Array.isArray(m.effective_mass_kg) ? (m.effective_mass_kg as number[][]) : [];
      typed.push(
        csvRow(["first_natural_frequency", num(m.first_frequency_hz), "Hz"]),
        ...freqs.map((f, i) => csvRow([`mode_${i + 1}_frequency`, f, "Hz"])),
        ...eff.map((e, i) => csvRow([`mode_${i + 1}_effective_mass_xyz`, e.map((x) => x.toPrecision(6)).join(" "), "kg"])),
        csvRow(["rigid_body_modes_excluded", num(m.rigid_body_mode_count), ""]),
        csvRow(["total_mass", r.massKg, "kg"]),
        csvRow(["orthogonality_error", num(m.orthogonality_error), "max|PhiT M Phi - I|"]),
        csvRow(["eigen_backward_error", r.residual, "relative"]),
      );
    } else {
      typed.push(
        csvRow(["max_von_mises_integration_point", r.maxVonMisesMpa, "MPa"]),
        csvRow(["max_displacement", r.maxDisplacementMm, "mm"]),
        csvRow(["min_safety_factor_yield", r.minSafetyFactor, "-"]),
        csvRow(["mass", r.massKg, "kg"]),
        csvRow(["residual", r.residual, "||Ku-f||/||f||"]),
      );
    }
    const lines = [
      csvRow(["field", "value", "unit"]),
      csvRow(["job_id", job.id, ""]),
      csvRow(["study", job.study.name, ""]),
      ...(type === "STATIC_STRUCTURAL" ? [] : [csvRow(["study_type", type, ""])]),
      csvRow(["model", job.study.revision.model.name, ""]),
      csvRow(["revision", snap.revision?.revision ?? job.study.revision.revision, ""]),
      csvRow(["material", snap.material?.name ?? "", ""]),
      csvRow(["input_hash", job.inputHash, "sha256"]),
      csvRow(["solver", [job.solver, job.solverVersion].filter(Boolean).join(" "), ""]),
      csvRow(["mesher", job.mesher ?? "", ""]),
      csvRow(["finished_at", job.finishedAt?.toISOString() ?? "", "UTC"]),
      ...typed,
      csvRow(["nodes", r.nodeCount, ""]),
      csvRow(["elements", r.elementCount, r.elementType]),
      ...(r.reactionForceN ?? []).map((v, i) => csvRow([`reaction_${"xyz"[i]}`, v, "N"])),
      ...(r.appliedForceN ?? []).map((v, i) => csvRow([`applied_${"xyz"[i]}`, v, "N"])),
      ...Object.entries(r.metrics).map(([k, v]) => csvRow([`metric:${k}`, typeof v === "object" ? JSON.stringify(v) : v, ""])),
      "",
      csvRow(["criterion_metric", "comparator", "threshold", "unit", "value", "status"]),
      ...r.criteriaEvaluation.map((c) => csvRow([c.metric, c.comparator, c.threshold, c.unit, c.value, c.status])),
      "",
      csvRow([
        "note",
        type === "STATIC_STRUCTURAL"
          ? "Linear-elastic small-strain static analysis with idealised boundary conditions. Not a safety certification."
          : `${limitationsFor(type)} ${NOT_CERTIFICATION}`,
        "",
      ]),
    ];
    body = lines.join("\r\n");
  } else {
    const { data } = await readFieldFile(r.fieldFileId);
    const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    let field;
    try {
      field = parseNcsr(ab);
    } catch (e) {
      return jsonError(422, `Result field could not be parsed: ${(e as Error).message}`);
    }
    const n = field.header.nodeCount;
    const p = field.positions;
    const analysis = ncsrAnalysis(field.header);
    const out: string[] = [];
    if (analysis === "THERMAL_STEADY") {
      const t = ncsrArray(field, "temperature");
      const q = ncsrArray(field, "heat_flux");
      const qm = q ? displacementMagnitude(q) : null;
      out.push(csvRow(["node", "x_mm", "y_mm", "z_mm", "temperature_c", "qx_w_m2", "qy_w_m2", "qz_w_m2", "q_mag_nodal_avg_w_m2"]));
      for (let i = 0; i < n; i++)
        out.push([i, p[3 * i], p[3 * i + 1], p[3 * i + 2], t ? t[i] : "", q ? q[3 * i] : "", q ? q[3 * i + 1] : "", q ? q[3 * i + 2] : "", qm ? qm[i] : ""].join(","));
    } else if (analysis === "MODAL") {
      const modes = [...(field.header.modes ?? [])].sort((a, b) => a.index - b.index);
      const arrays = modes.map((md) => ncsrArray(field, md.field));
      out.push(
        csvRow([
          "node",
          "x_mm",
          "y_mm",
          "z_mm",
          ...modes.flatMap((md) => ["x", "y", "z"].map((c) => `mode${md.index}_${md.frequencyHz.toPrecision(6)}Hz_phi${c}_normalised`)),
        ]),
      );
      for (let i = 0; i < n; i++)
        out.push([i, p[3 * i], p[3 * i + 1], p[3 * i + 2], ...arrays.flatMap((a): (number | string)[] => (a ? [a[3 * i], a[3 * i + 1], a[3 * i + 2]] : ["", "", ""]))].join(","));
    } else {
      const mag = field.displacement ? displacementMagnitude(field.displacement) : null;
      out.push(csvRow(["node", "x_mm", "y_mm", "z_mm", "ux_mm", "uy_mm", "uz_mm", "u_mag_mm", "von_mises_nodal_avg_mpa"]));
      for (let i = 0; i < n; i++) {
        const d = field.displacement;
        out.push([i, p[3 * i], p[3 * i + 1], p[3 * i + 2], d ? d[3 * i] : "", d ? d[3 * i + 1] : "", d ? d[3 * i + 2] : "", mag ? mag[i] : "", field.vonMises ? field.vonMises[i] : ""].join(","));
      }
    }
    body = out.join("\r\n");
  }
  if (user) await audit({ actorId: user.id, action: "result.exported_csv", entityType: "simulation_job", entityId: job.id, metadata: { kind }, ip: await clientIp() });
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="natcad-${job.id}-${kind}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
});
