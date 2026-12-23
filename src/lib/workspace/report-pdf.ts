import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Prisma } from "@prisma/client";
import { metricLabel } from "../simulation/config";

/**
 * Engineering report PDF. Every value printed here comes from stored records:
 * simulation_jobs.input_snapshot, simulation_results and validation_checks. Nothing is synthesised.
 */

export type ReportJob = Prisma.SimulationJobGetPayload<{
  include: { result: true; study: { include: { revision: { include: { model: true } } } } };
}>;
export type ReportCheck = Prisma.ValidationCheckGetPayload<{ include: { requirement: true } }>;

export const REPORT_LIMITATIONS = [
  "Linear elastic material model: no plasticity, creep, fatigue, buckling or other nonlinear behaviour is represented.",
  "Small-deformation (geometrically linear) theory; results are not valid for large displacements or rotations.",
  "Boundary conditions are idealised (perfectly fixed faces, uniformly distributed loads); real supports and load paths differ.",
  "Material properties are typical handbook values unless stated otherwise; they are not certified data for a specific batch or supplier.",
  "Stress concentrations at sharp re-entrant corners and at constrained edges are mesh-dependent and may not converge.",
  "Contact, friction, bolt pre-load, residual stress, temperature and manufacturing tolerances are not modelled unless explicitly listed.",
];

export const THERMAL_REPORT_LIMITATIONS = [
  "Steady-state conduction only: transient warm-up, thermal mass and time to temperature are not represented.",
  "Thermal conductivity is a constant, isotropic handbook value; its temperature dependence is not modelled.",
  "Radiation is not modelled. Convection uses user-specified, uniform film coefficients h and ambient temperatures; h is not computed from the airflow and is an idealisation.",
  "Faces without a boundary condition are perfectly insulated (adiabatic). Contact and interface (TIM) resistances are not modelled.",
  "Thermal expansion and thermal stresses are not computed.",
];

export const MODAL_REPORT_LIMITATIONS = [
  "Linear, undamped, small-vibration analysis: frequencies and mode shapes only; no damping, forced or random response, and no stresses.",
  "Natural frequencies are sensitive to boundary conditions: FIXED faces are perfectly rigid, so real (compliant) supports usually give lower frequencies.",
  "Mode-shape amplitudes are normalised and carry no physical magnitude.",
  "Without constraints (free-free) six rigid-body modes at ~0 Hz exist; they are reported separately and excluded from the elastic modes.",
  "Material properties (E, density) are typical handbook values; pre-stress, added masses and joints are not modelled unless explicitly listed.",
];

export function limitationsForType(type: string): string[] {
  if (type === "THERMAL_STEADY") return THERMAL_REPORT_LIMITATIONS;
  if (type === "MODAL") return MODAL_REPORT_LIMITATIONS;
  return REPORT_LIMITATIONS;
}

export const REPORT_DISCLAIMER =
  "This report presents computed and recorded engineering evidence. Simulation results alone do not establish safety, fitness for purpose or regulatory certification. Regulated or safety-critical applications require independent professional engineering review against the applicable standards, supported by physical testing where appropriate.";

class Writer {
  doc!: PDFDocument;
  font!: PDFFont;
  bold!: PDFFont;
  mono!: PDFFont;
  page!: PDFPage;
  y = 0;
  readonly W = 595.28;
  readonly H = 841.89;
  readonly M = 50;
  private ok = new Map<string, boolean>();
  footer = "";

  static async create(footer: string) {
    const w = new Writer();
    w.doc = await PDFDocument.create();
    w.font = await w.doc.embedFont(StandardFonts.Helvetica);
    w.bold = await w.doc.embedFont(StandardFonts.HelveticaBold);
    w.mono = await w.doc.embedFont(StandardFonts.Courier);
    w.footer = footer;
    w.newPage();
    return w;
  }

  /** Standard fonts use WinAnsi; map common engineering symbols and drop anything unencodable. */
  clean(s: string) {
    const mapped = s
      .replace(/≤/g, "<=")
      .replace(/≥/g, ">=")
      .replace(/[–—]/g, "-")
      .replace(/→/g, "->")
      .replace(/←/g, "<-")
      .replace(/ν/g, "nu")
      .replace(/σ/g, "sigma")
      .replace(/ε/g, "eps")
      .replace(/[‖]/g, "||")
      .replace(/\t/g, "  ");
    let out = "";
    for (const ch of mapped) {
      let good = this.ok.get(ch);
      if (good === undefined) {
        try {
          this.font.widthOfTextAtSize(ch, 10);
          good = true;
        } catch {
          good = false;
        }
        this.ok.set(ch, good);
      }
      out += good ? ch : "?";
    }
    return out;
  }

  newPage() {
    this.page = this.doc.addPage([this.W, this.H]);
    this.y = this.H - this.M;
    const n = this.doc.getPageCount();
    this.page.drawText(this.clean(`${this.footer}   |   page ${n}`), { x: this.M, y: 28, size: 7.5, font: this.font, color: rgb(0.45, 0.45, 0.45) });
  }

  ensure(h: number) {
    if (this.y - h < this.M + 10) this.newPage();
  }

  wrap(text: string, font: PDFFont, size: number, width: number) {
    const lines: string[] = [];
    for (const para of this.clean(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const cand = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(cand, size) <= width) line = cand;
        else {
          if (line) lines.push(line);
          // Hard-break very long tokens (hashes, ids).
          let w = word;
          while (font.widthOfTextAtSize(w, size) > width) {
            let i = w.length;
            while (i > 1 && font.widthOfTextAtSize(w.slice(0, i), size) > width) i--;
            lines.push(w.slice(0, i));
            w = w.slice(i);
          }
          line = w;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  text(t: string, o: { size?: number; font?: PDFFont; color?: [number, number, number]; indent?: number; gap?: number } = {}) {
    const size = o.size ?? 9.5;
    const font = o.font ?? this.font;
    const x = this.M + (o.indent ?? 0);
    const lines = this.wrap(t, font, size, this.W - x - this.M);
    for (const l of lines) {
      this.ensure(size + 3);
      this.page.drawText(l, { x, y: this.y - size, size, font, color: rgb(...(o.color ?? [0.1, 0.1, 0.12])) });
      this.y -= size + 3.2;
    }
    this.y -= o.gap ?? 3;
  }

  h1(t: string) {
    this.ensure(40);
    this.text(t, { size: 18, font: this.bold, gap: 6 });
  }

  h2(t: string) {
    this.ensure(36);
    this.y -= 8;
    this.page.drawLine({ start: { x: this.M, y: this.y }, end: { x: this.W - this.M, y: this.y }, thickness: 0.5, color: rgb(0.75, 0.75, 0.75) });
    this.y -= 6;
    this.text(t.toUpperCase(), { size: 10, font: this.bold, color: [0.2, 0.2, 0.45], gap: 4 });
  }

  h3(t: string) {
    this.ensure(26);
    this.y -= 2;
    this.text(t, { size: 10.5, font: this.bold, gap: 2 });
  }

  kv(rows: [string, string | number | null | undefined][]) {
    const keyW = 150;
    for (const [k, v] of rows) {
      const val = v === null || v === undefined || v === "" ? "-" : String(v);
      const lines = this.wrap(val, this.font, 9, this.W - this.M * 2 - keyW);
      this.ensure(12 * lines.length);
      this.page.drawText(this.clean(k), { x: this.M, y: this.y - 9, size: 8.5, font: this.bold, color: rgb(0.35, 0.35, 0.38) });
      for (const l of lines) {
        this.page.drawText(l, { x: this.M + keyW, y: this.y - 9, size: 9, font: this.font, color: rgb(0.1, 0.1, 0.12) });
        this.y -= 12;
      }
    }
    this.y -= 4;
  }

  table(cols: { label: string; width: number }[], rows: string[][]) {
    const total = cols.reduce((s, c) => s + c.width, 0);
    const scale = (this.W - this.M * 2) / total;
    const ws = cols.map((c) => c.width * scale);
    const drawRow = (cells: string[], font: PDFFont, size: number) => {
      const wrapped = cells.map((c, i) => this.wrap(c || "-", font, size, ws[i] - 4));
      const h = Math.max(...wrapped.map((w) => w.length)) * (size + 2.5) + 4;
      this.ensure(h);
      let x = this.M;
      wrapped.forEach((lines, i) => {
        lines.forEach((l, j) => this.page.drawText(l, { x: x + 2, y: this.y - size - 1 - j * (size + 2.5), size, font, color: rgb(0.1, 0.1, 0.12) }));
        x += ws[i];
      });
      this.y -= h;
      this.page.drawLine({ start: { x: this.M, y: this.y + 1 }, end: { x: this.W - this.M, y: this.y + 1 }, thickness: 0.3, color: rgb(0.82, 0.82, 0.82) });
    };
    drawRow(cols.map((c) => c.label), this.bold, 8);
    for (const r of rows) drawRow(r, this.font, 8);
    this.y -= 6;
  }
}

type Snapshot = {
  study?: { id?: string; name?: string; type?: string };
  revision?: { id?: string; modelId?: string; revision?: number; sourceFileKey?: string; sourceFileSha256?: string; sourceFormat?: string; units?: string };
  material?: { name?: string; youngsModulusMpa?: number; poissonRatio?: number; densityKgM3?: number; yieldStrengthMpa?: number | null; source?: string; thermalConductivityWmK?: number | null };
  config?: {
    analysis?: string;
    units?: string;
    mesh?: { sizeMm?: number | null; order?: number };
    boundaryConditions?: { id?: string; type: string; label?: string; faces?: number[]; temperatureC?: number; fluxWm2?: number; hWm2K?: number; ambientC?: number; qWm3?: number }[];
    modeCount?: number;
    frequencyShiftHz?: number | null;
    constraints?: { id?: string; type: string; label?: string; faces?: number[]; ux?: number | null; uy?: number | null; uz?: number | null }[];
    loads?: { id?: string; type: string; label?: string; faces?: number[]; vector?: number[]; magnitudeMpa?: number }[];
  };
  criteria?: { metric: string; comparator: string; threshold: number; unit: string; requirementId?: string | null }[];
  submittedAt?: string;
};

const fmt = (n: unknown, digits = 4) => (typeof n === "number" && Number.isFinite(n) ? Number(n.toPrecision(digits)).toString() : "-");
const iso = (d: Date | null | undefined) => (d ? d.toISOString().replace("T", " ").slice(0, 19) + " UTC" : "-");

export async function renderEngineeringReport(input: {
  title: string;
  project: { code: string; name: string; clientOrg: string | null; industry: string; discipline: string };
  jobs: ReportJob[];
  checks: ReportCheck[];
  generatedBy: string;
  generatedAt: Date;
  reportId: string;
}): Promise<Buffer> {
  const w = await Writer.create(`${input.project.code} - ${input.title} - report ${input.reportId} - DRAFT until approved`);
  w.text("NATCADSTUDIOS  -  ENGINEERING REPORT", { size: 8, font: w.bold, color: [0.3, 0.3, 0.6] });
  w.h1(input.title);
  w.kv([
    ["Project", `${input.project.code} - ${input.project.name}`],
    ["Client organisation", input.project.clientOrg],
    ["Industry / discipline", `${input.project.industry} / ${input.project.discipline}`],
    ["Report id", input.reportId],
    ["Generated", `${iso(input.generatedAt)} by ${input.generatedBy}`],
    ["Contents", `${input.jobs.length} simulation job(s), ${input.checks.length} validation check(s)`],
    ["Approval status", "Status is tracked in the project workspace (DRAFT -> APPROVED -> RELEASED)."],
  ]);
  w.text(REPORT_DISCLAIMER, { size: 8.5, color: [0.55, 0.2, 0.15] });

  input.jobs.forEach((job, idx) => {
    const s = (job.inputSnapshot ?? {}) as Snapshot;
    const r = job.result;
    w.h2(`${idx + 1}. Simulation: ${s.study?.name ?? job.study.name}`);
    w.h3("Model and revision");
    w.kv([
      ["Model", `${job.study.revision.model.name} (${job.study.revision.model.slug})`],
      ["Revision", `Rev ${s.revision?.revision ?? job.study.revision.revision}${job.study.revision.label ? ` - ${job.study.revision.label}` : ""}`],
      ["Source format / units", `${s.revision?.sourceFormat ?? job.study.revision.sourceFormat} / ${s.revision?.units ?? job.study.revision.units}`],
      ["Source file SHA-256", s.revision?.sourceFileSha256],
      ["Study type", s.study?.type ?? job.study.type],
      ["Job id", job.id],
      ["Input hash (SHA-256)", job.inputHash],
    ]);

    const type = s.study?.type ?? job.study.type;
    const meshRow: [string, string] = ["Mesh", `element order ${s.config?.mesh?.order ?? "-"} (${s.config?.mesh?.order === 1 ? "linear tet4" : "quadratic tet10"}), target size ${s.config?.mesh?.sizeMm ? `${s.config.mesh.sizeMm} mm` : "automatic"}`];
    w.h3("Inputs (from the immutable job input snapshot)");
    if (type === "THERMAL_STEADY") {
      w.kv([
        ["Analysis", "Steady-state heat conduction"],
        ["Unit system", "geometry mm; T degC; heat flux W/m2; film coefficient W/m2K; heat generation W/m3 (converted to mm-W-degC by the engine)"],
        ["Material", s.material?.name],
        ["Thermal conductivity k", s.material?.thermalConductivityWmK != null ? `${fmt(s.material.thermalConductivityWmK, 6)} W/(m K), constant and isotropic` : "not defined"],
        ["Material data source", s.material?.source],
        ["Unspecified faces", "adiabatic (insulated)"],
        meshRow,
      ]);
      const bcs = s.config?.boundaryConditions ?? [];
      if (bcs.length)
        w.table(
          [{ label: "Boundary condition", width: 2 }, { label: "Type", width: 1.5 }, { label: "Faces", width: 1.8 }, { label: "Value", width: 2.2 }],
          bcs.map((b) => [
            b.label || b.id || "-",
            b.type,
            b.type === "VOLUMETRIC_HEAT" ? "whole solid" : (b.faces ?? []).join(", "),
            b.type === "TEMPERATURE"
              ? `T = ${fmt(b.temperatureC, 6)} degC`
              : b.type === "HEAT_FLUX"
                ? `q = ${fmt(b.fluxWm2, 6)} W/m2 into the body`
                : b.type === "CONVECTION"
                  ? `h = ${fmt(b.hWm2K, 6)} W/m2K, T_ambient = ${fmt(b.ambientC, 6)} degC`
                  : `Q = ${fmt(b.qWm3, 6)} W/m3`,
          ]),
        );
    } else if (type === "MODAL") {
      w.kv([
        ["Analysis", "Undamped free vibration (modal)"],
        ["Unit system", "mm-N-tonne-s (frequencies in Hz)"],
        ["Material", s.material?.name],
        ["Young's modulus", s.material?.youngsModulusMpa !== undefined ? `${fmt(s.material.youngsModulusMpa, 6)} MPa` : null],
        ["Poisson's ratio", fmt(s.material?.poissonRatio)],
        ["Density", s.material?.densityKgM3 !== undefined ? `${fmt(s.material.densityKgM3, 6)} kg/m3` : null],
        ["Material data source", s.material?.source],
        ["Modes requested", `${s.config?.modeCount ?? "-"}${s.config?.frequencyShiftHz ? ` nearest ${s.config.frequencyShiftHz} Hz (frequency shift)` : ", lowest first"}`],
        meshRow,
      ]);
      if (!(s.config?.constraints ?? []).length) w.text("No constraints: free-free analysis (rigid-body modes reported separately).", { size: 9 });
    } else
    w.kv([
      ["Unit system", s.config?.units ?? "mm-N-MPa"],
      ["Material", s.material?.name],
      ["Young's modulus", s.material?.youngsModulusMpa !== undefined ? `${fmt(s.material.youngsModulusMpa, 6)} MPa` : null],
      ["Poisson's ratio", fmt(s.material?.poissonRatio)],
      ["Density", s.material?.densityKgM3 !== undefined ? `${fmt(s.material.densityKgM3, 6)} kg/m3` : null],
      ["Yield strength", s.material?.yieldStrengthMpa ? `${fmt(s.material.yieldStrengthMpa, 6)} MPa` : "not defined"],
      ["Material data source", s.material?.source],
      ["Mesh", `element order ${s.config?.mesh?.order ?? "-"} (${s.config?.mesh?.order === 1 ? "linear tet4" : "quadratic tet10"}), target size ${s.config?.mesh?.sizeMm ? `${s.config.mesh.sizeMm} mm` : "automatic"}`],
    ]);
    const cons = s.config?.constraints ?? [];
    if (cons.length)
      w.table(
        [{ label: "Constraint", width: 2 }, { label: "Type", width: 1.3 }, { label: "Faces", width: 2 }, { label: "Prescribed (mm)", width: 2 }],
        cons.map((c) => [
          c.label || c.id || "-",
          c.type,
          (c.faces ?? []).join(", "),
          c.type === "DISPLACEMENT" ? `ux=${c.ux ?? "free"} uy=${c.uy ?? "free"} uz=${c.uz ?? "free"}` : "all DOF fixed",
        ]),
      );
    const loads = s.config?.loads ?? [];
    if (loads.length)
      w.table(
        [{ label: "Load", width: 2 }, { label: "Type", width: 1.3 }, { label: "Faces", width: 2 }, { label: "Value", width: 2 }],
        loads.map((l) => [
          l.label || l.id || "-",
          l.type,
          l.type === "GRAVITY" ? "body" : (l.faces ?? []).join(", "),
          l.type === "FORCE" ? `F = [${(l.vector ?? []).join(", ")}] N (total)` : l.type === "PRESSURE" ? `${l.magnitudeMpa} MPa` : `a = [${(l.vector ?? []).join(", ")}] m/s2`,
        ]),
      );
    w.h3("Assumptions");
    w.text(job.study.assumptions || "No additional study-specific assumptions were recorded. The general limitations below apply.");

    w.h3("Solver and execution");
    w.kv([
      ["Solver", job.solver],
      ["Solver version", job.solverVersion],
      ["Mesher", job.mesher],
      ["Submitted (snapshot)", s.submittedAt ?? iso(job.queuedAt)],
      ["Started", iso(job.startedAt)],
      ["Finished", iso(job.finishedAt)],
      ["Job status", job.status],
    ]);

    w.h3("Results (from simulation_results, written by the engine worker)");
    if (!r) w.text("No stored solver result exists for this job; no results are reported.", { color: [0.6, 0.2, 0.15] });
    else {
      const mq = (r.meshQuality ?? {}) as Record<string, unknown>;
      const m = (r.metrics ?? {}) as Record<string, unknown>;
      const meshRows: [string, string | null][] = [
        ["Mesh", `${r.nodeCount} nodes, ${r.elementCount} elements (${r.elementType})`],
        ["Mesh quality", Object.keys(mq).length ? Object.entries(mq).map(([k, v]) => `${k}=${typeof v === "number" ? fmt(v) : String(v)}`).join(", ") : null],
      ];
      if (type === "THERMAL_STEADY") {
        w.kv([
          ...meshRows,
          ["Max temperature", `${fmt(m.max_temperature_c, 5)} degC`],
          ["Min temperature", `${fmt(m.min_temperature_c, 5)} degC`],
          ["Max heat flux |q|", `${fmt(m.max_heat_flux_w_m2)} W/m2 (unaveraged integration-point maximum; nodal-averaged ${fmt(m.max_heat_flux_nodal_avg_w_m2)} W/m2)`],
          ["Heat in / heat out", `${fmt(m.heat_in_w, 5)} W / ${fmt(m.heat_out_w, 5)} W`],
          ["Energy imbalance", typeof m.energy_imbalance_rel === "number" ? `${m.energy_imbalance_rel.toExponential(2)} (relative)` : null],
          ["Solve residual ||KT-f||/||f||", r.residual !== null ? r.residual.toExponential(3) : null],
        ]);
        const hb = Array.isArray(m.heat_flow_by_bc_w) ? (m.heat_flow_by_bc_w as { label?: string; type?: string; heatInW?: number }[]) : [];
        if (hb.length)
          w.table(
            [{ label: "Boundary condition", width: 3 }, { label: "Type", width: 1.6 }, { label: "Heat into body (W)", width: 1.8 }],
            hb.map((h) => [h.label ?? "-", h.type ?? "-", fmt(h.heatInW, 5)]),
          );
        w.text("Positive heat flow enters the solid; negative leaves it. At steady state the sum is zero (energy balance).", { size: 8, color: [0.35, 0.35, 0.38] });
      } else if (type === "MODAL") {
        w.kv([
          ...meshRows,
          ["First natural frequency", typeof m.first_frequency_hz === "number" ? `${fmt(m.first_frequency_hz, 6)} Hz` : "not evaluated (frequency shift)"],
          ["Rigid-body modes", `${fmt(m.rigid_body_mode_count)} (excluded from the elastic modes)`],
          ["Total mass", r.massKg !== null ? `${fmt(r.massKg)} kg` : null],
          ["M-orthogonality error", typeof m.orthogonality_error === "number" ? m.orthogonality_error.toExponential(2) : null],
          ["Eigen backward error", r.residual !== null ? r.residual.toExponential(3) : null],
        ]);
        const fr = Array.isArray(m.frequencies_hz) ? (m.frequencies_hz as number[]) : [];
        const eff = Array.isArray(m.effective_mass_kg) ? (m.effective_mass_kg as number[][]) : [];
        const tot = r.massKg ?? 0;
        if (fr.length)
          w.table(
            [{ label: "Mode", width: 0.8 }, { label: "Frequency (Hz)", width: 1.6 }, { label: "Eff. mass x (%)", width: 1.5 }, { label: "Eff. mass y (%)", width: 1.5 }, { label: "Eff. mass z (%)", width: 1.5 }],
            fr.map((f, i) => [String(i + 1), fmt(f, 6), ...[0, 1, 2].map((k) => (eff[i] && tot ? fmt((100 * eff[i][k]) / tot, 3) : "-"))]),
          );
        w.text("Mode shapes are normalised; their amplitudes have no physical magnitude. View them in the Studio (RESULTS).", { size: 8, color: [0.35, 0.35, 0.38] });
      } else {
      w.kv([
        ...meshRows,
        ["Max von Mises stress", r.maxVonMisesMpa !== null ? `${fmt(r.maxVonMisesMpa)} MPa (unaveraged element integration-point maximum)` : null],
        ["Max displacement", r.maxDisplacementMm !== null ? `${fmt(r.maxDisplacementMm)} mm` : null],
        ["Min safety factor (yield)", r.minSafetyFactor !== null ? fmt(r.minSafetyFactor) : "not computed"],
        ["Reaction force [Rx,Ry,Rz]", Array.isArray(r.reactionForceN) ? `[${(r.reactionForceN as number[]).map((v) => fmt(v)).join(", ")}] N` : null],
        ["Applied force", Array.isArray(r.appliedForceN) ? `[${(r.appliedForceN as number[]).map((v) => fmt(v)).join(", ")}] N` : null],
        ["Mass", r.massKg !== null ? `${fmt(r.massKg)} kg` : null],
        ["Solve residual ||Ku-f||/||f||", r.residual !== null ? r.residual.toExponential(3) : null],
      ]);
      w.text(
        "Note: the contour plots in the Studio use nodal von Mises values averaged from integration points; the maximum reported above is the unaveraged integration-point maximum and is therefore equal to or higher than the plotted nodal maximum.",
        { size: 8, color: [0.35, 0.35, 0.38] },
      );
      }
      const metrics = (r.metrics ?? {}) as Record<string, unknown>;
      const extra = Object.entries(metrics).filter(([, v]) => typeof v === "number" || typeof v === "string");
      if (extra.length) w.table([{ label: "Additional metric", width: 3 }, { label: "Value", width: 2 }], extra.map(([k, v]) => [k, typeof v === "number" ? fmt(v, 6) : String(v)]));

      w.h3("Criteria evaluation");
      const ce = Array.isArray(r.criteriaEvaluation) ? (r.criteriaEvaluation as { metric: string; comparator: string; threshold: number; unit: string; value: number | null; status: string }[]) : [];
      if (!ce.length) w.text("No acceptance criteria were defined for this study.");
      else
        w.table(
          [{ label: "Criterion", width: 3 }, { label: "Required", width: 1.6 }, { label: "Computed", width: 1.4 }, { label: "Status", width: 1.3 }],
          ce.map((c) => [
            metricLabel(c.metric).label,
            `${c.comparator} ${c.threshold} ${c.unit}`,
            c.value === null || c.value === undefined ? "-" : `${fmt(c.value)} ${c.unit}`,
            c.status,
          ]),
        );
    }
  });

  if (input.checks.length) {
    w.h2(`${input.jobs.length + 1}. Validation status`);
    w.table(
      [
        { label: "Check", width: 2.6 },
        { label: "Requirement", width: 1.3 },
        { label: "Source", width: 1.4 },
        { label: "Measured / threshold", width: 1.8 },
        { label: "Status", width: 1.2 },
        { label: "Evaluated", width: 1.3 },
      ],
      input.checks.map((c) => [
        c.name,
        c.requirement?.code ?? "-",
        c.source,
        c.measuredValue !== null ? `${fmt(c.measuredValue)}${c.threshold !== null ? ` ${c.comparator ?? ""} ${fmt(c.threshold)}` : ""} ${c.unit ?? ""}` : "-",
        c.status,
        c.evaluatedAt ? c.evaluatedAt.toISOString().slice(0, 10) : "-",
      ]),
    );
    const notes = input.checks.filter((c) => c.notes || c.correctiveAction);
    for (const c of notes) w.text(`${c.name}: ${[c.notes, c.correctiveAction ? `Corrective action: ${c.correctiveAction}` : null].filter(Boolean).join(" ")}`, { size: 8.5 });
  }

  w.h2("Limitations");
  const types = [...new Set(input.jobs.map((j) => ((j.inputSnapshot ?? {}) as Snapshot).study?.type ?? j.study.type))];
  if (input.jobs.length)
    for (const t of types) {
      if (types.length > 1) w.text(t === "THERMAL_STEADY" ? "Steady-state thermal studies:" : t === "MODAL" ? "Modal studies:" : "Static structural studies:", { size: 9, font: w.bold });
      for (const l of limitationsForType(t)) w.text(`-  ${l}`, { size: 9 });
    }
  else
    w.text(
      "No simulation results are included in this report. Validation checks are reported as recorded; physical test results are valid only for the tested specimens, conditions and equipment listed in their test records, and engineering review checks reflect the reviewer's judgement at the time of review.",
      { size: 9 },
    );
  w.h2("Disclaimer");
  w.text(REPORT_DISCLAIMER, { size: 9 });

  const bytes = await w.doc.save();
  return Buffer.from(bytes);
}
