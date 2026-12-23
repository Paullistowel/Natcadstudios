import "server-only";
import { createHash } from "crypto";
import type { Material, ModelRevision, SimulationStudy, StoredFile } from "@prisma/client";
import type { AnyStudyConfig, Criterion } from "./config";

/**
 * Immutable job input snapshot (docs/CONTRACTS.md §4) and its canonical hash.
 * Canonical JSON = keys sorted recursively, no whitespace, `undefined` dropped.
 */

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Non-finite number in snapshot");
    return JSON.stringify(value ?? null);
  }
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : canonicalJson(v))).join(",")}]`;
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

export function sha256Hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

export type InputSnapshot = {
  study: { id: string; name: string; type: string };
  revision: {
    id: string;
    modelId: string;
    revision: number;
    sourceFileKey: string;
    sourceFileSha256: string;
    sourceFormat: string;
    units: string;
  };
  material: {
    id: string;
    name: string;
    youngsModulusMpa: number;
    poissonRatio: number;
    densityKgM3: number;
    yieldStrengthMpa: number | null;
    source: string;
    /** W/(m·K). Present only in THERMAL_STEADY snapshots (additive key; static snapshots are unchanged). */
    thermalConductivityWmK?: number | null;
  };
  config: AnyStudyConfig;
  criteria: Criterion[];
  submittedAt: string;
};

export function buildInputSnapshot(args: {
  study: Pick<SimulationStudy, "id" | "name" | "type">;
  revision: Pick<ModelRevision, "id" | "modelId" | "revision" | "sourceFormat" | "units">;
  sourceFile: Pick<StoredFile, "key" | "sha256">;
  material: Material;
  config: AnyStudyConfig;
  criteria: Criterion[];
  submittedAt?: Date;
}): { snapshot: InputSnapshot; hash: string } {
  const { study, revision, sourceFile, material, config, criteria } = args;
  const snapshot: InputSnapshot = {
    study: { id: study.id, name: study.name, type: study.type },
    revision: {
      id: revision.id,
      modelId: revision.modelId,
      revision: revision.revision,
      sourceFileKey: sourceFile.key,
      sourceFileSha256: sourceFile.sha256,
      sourceFormat: revision.sourceFormat,
      units: revision.units,
    },
    material: {
      id: material.id,
      name: material.name,
      youngsModulusMpa: material.youngsModulusMpa,
      poissonRatio: material.poissonRatio,
      densityKgM3: material.densityKgM3,
      yieldStrengthMpa: material.yieldStrengthMpa,
      source: material.source,
      // Mirrors engine/natcad_engine/jobs.py build_snapshot: added for thermal studies only.
      ...(study.type === "THERMAL_STEADY" ? { thermalConductivityWmK: material.thermalConductivity } : {}),
    },
    config,
    criteria: criteria.map((c) => ({ ...c, requirementId: c.requirementId ?? null })),
    submittedAt: (args.submittedAt ?? new Date()).toISOString(),
  };
  // Round-trip through canonical JSON so the stored object is exactly what was hashed.
  const canonical = canonicalJson(snapshot);
  return { snapshot: JSON.parse(canonical) as InputSnapshot, hash: sha256Hex(canonical) };
}
