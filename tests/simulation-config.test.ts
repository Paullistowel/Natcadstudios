import { describe, expect, it } from "vitest";
import type { Material } from "@prisma/client";
import { configSchemaFor, studyConfigSchema, validateStudySetup } from "@/lib/simulation/config";
import { emptyConfig, parseDraftConfig, studyInputSchema, studySetupIssues } from "@/lib/simulation/study-input";
import { buildInputSnapshot, canonicalJson } from "@/lib/simulation/snapshot";

const revision = { status: "READY", feaEligible: true, allFaces: [1, 2, 3, 4, 5, 6] };
const alu = { youngsModulusMpa: 68900, poissonRatio: 0.33, densityKgM3: 2700, yieldStrengthMpa: 276, thermalConductivity: 167 };
const errors = (issues: { level: string; message: string }[]) => issues.filter((i) => i.level === "error").map((i) => i.message);

describe("static structural config (backwards compatible)", () => {
  const stored = {
    units: "mm-N-MPa",
    mesh: { sizeMm: null, order: 2 },
    constraints: [{ id: "c1", type: "FIXED", faces: [1] }],
    loads: [{ id: "l1", type: "FORCE", faces: [2], vector: [0, 0, -100] }],
  };
  it("parses unchanged and validates as before", () => {
    const r = studyConfigSchema.parse(stored);
    expect(r).toEqual(stored);
    expect(configSchemaFor("STATIC_STRUCTURAL")).toBe(studyConfigSchema);
    expect(errors(validateStudySetup({ config: r, material: alu, revision }))).toEqual([]);
  });
  it("keeps the static snapshot free of thermal keys (stable input hashes)", () => {
    const { snapshot } = buildInputSnapshot({
      study: { id: "s", name: "n", type: "STATIC_STRUCTURAL" },
      revision: { id: "r", modelId: "m", revision: 1, sourceFormat: "STEP", units: "mm" },
      sourceFile: { key: "k", sha256: "0".repeat(64) },
      material: { id: "mat", name: "Al", source: "handbook", ultimateStrengthMpa: null, category: "METAL", notes: null, createdAt: new Date(0), ...alu } as Material,
      config: studyConfigSchema.parse(stored),
      criteria: [],
      submittedAt: new Date(0),
    });
    expect(Object.keys(snapshot.material).sort()).toEqual(["densityKgM3", "id", "name", "poissonRatio", "source", "yieldStrengthMpa", "youngsModulusMpa"]);
    expect(canonicalJson(snapshot)).not.toContain("analysis");
  });
});

describe("thermal config", () => {
  const cfg = {
    ...emptyConfig("THERMAL_STEADY"),
    boundaryConditions: [
      { id: "q", type: "HEAT_FLUX" as const, faces: [1], fluxWm2: 5000 },
      { id: "c", type: "CONVECTION" as const, faces: [2, 3], hWm2K: 10, ambientC: 25 },
    ],
  };
  it("accepts a well-posed setup", () => {
    const { issues, config } = studySetupIssues({ type: "THERMAL_STEADY", config: cfg, criteria: [{ metric: "max_temperature_c", comparator: "<=", threshold: 85, unit: "°C" }], material: alu, revision });
    expect(errors(issues)).toEqual([]);
    expect(config).toMatchObject({ analysis: "THERMAL_STEADY", unspecifiedFaces: "ADIABATIC" });
  });
  it("rejects a singular setup (heat input only) and a material without k", () => {
    const only = { ...cfg, boundaryConditions: [cfg.boundaryConditions[0]] };
    expect(errors(studySetupIssues({ type: "THERMAL_STEADY", config: only, criteria: [], material: alu, revision }).issues).join(" ")).toMatch(/TEMPERATURE or CONVECTION/);
    expect(errors(studySetupIssues({ type: "THERMAL_STEADY", config: cfg, criteria: [], material: { ...alu, thermalConductivity: null }, revision }).issues).join(" ")).toMatch(/thermal conductivity/);
  });
  it("rejects structural criteria and non-positive h", () => {
    const bad = { ...cfg, boundaryConditions: [{ ...cfg.boundaryConditions[1], hWm2K: 0 }] };
    const e = errors(studySetupIssues({ type: "THERMAL_STEADY", config: bad, criteria: [{ metric: "max_von_mises_mpa", comparator: "<=", threshold: 1, unit: "MPa" }], material: alu, revision }).issues).join(" ");
    expect(e).toMatch(/Film coefficient must be positive/);
    expect(e).toMatch(/not a result of a thermal steady study/);
  });
  it("adds k to the snapshot of thermal studies only", () => {
    const { snapshot } = buildInputSnapshot({
      study: { id: "s", name: "n", type: "THERMAL_STEADY" },
      revision: { id: "r", modelId: "m", revision: 1, sourceFormat: "STEP", units: "mm" },
      sourceFile: { key: "k", sha256: "0".repeat(64) },
      material: { id: "mat", name: "Al", source: "handbook", ultimateStrengthMpa: null, category: "METAL", notes: null, createdAt: new Date(0), ...alu } as Material,
      config: configSchemaFor("THERMAL_STEADY").parse(cfg),
      criteria: [],
    });
    expect(snapshot.material.thermalConductivityWmK).toBe(167);
  });
});

describe("modal config", () => {
  it("allows free-free with a warning and rejects nonzero displacements", () => {
    const free = emptyConfig("MODAL");
    const r = studySetupIssues({ type: "MODAL", config: free, criteria: [{ metric: "first_frequency_hz", comparator: ">=", threshold: 100, unit: "Hz" }], material: alu, revision });
    expect(errors(r.issues)).toEqual([]);
    expect(r.issues.some((i) => /free-free/.test(i.message))).toBe(true);
    const moved = { ...free, constraints: [{ id: "d", type: "DISPLACEMENT" as const, faces: [1], ux: 0.5, uy: null, uz: null }] };
    expect(errors(studySetupIssues({ type: "MODAL", config: moved, criteria: [], material: alu, revision }).issues).join(" ")).toMatch(/only hold a component at 0/);
  });
  it("bounds the number of modes and needs density", () => {
    expect(parseDraftConfig("MODAL", { ...emptyConfig("MODAL"), modeCount: 21 }).success).toBe(false);
    expect(errors(studySetupIssues({ type: "MODAL", config: emptyConfig("MODAL"), criteria: [], material: { ...alu, densityKgM3: 0 }, revision }).issues).join(" ")).toMatch(/density/);
  });
});

describe("study input", () => {
  it("parses the config with the schema of the study type", () => {
    const ok = studyInputSchema.safeParse({ revisionId: "r", name: "Heat", type: "THERMAL_STEADY", materialId: null, config: emptyConfig("THERMAL_STEADY") });
    expect(ok.success).toBe(true);
    const wrong = studyInputSchema.safeParse({ revisionId: "r", name: "Heat", type: "THERMAL_STEADY", materialId: null, config: emptyConfig() });
    expect(wrong.success).toBe(false);
    const cfd = studyInputSchema.safeParse({ revisionId: "r", name: "Flow", type: "CFD", materialId: null, config: {} });
    expect(cfd.success).toBe(false);
  });
});
