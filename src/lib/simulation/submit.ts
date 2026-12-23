import "server-only";
import type { Material, Model, ModelRevision, SimulationStudy } from "@prisma/client";
import { db } from "../db";
import { allFaceTags, parsePartTree } from "../models/types";
import { criterionSchema, type Criterion, type SetupIssue } from "./config";
import { normaliseCriteria, studySetupIssues } from "./study-input";
import { buildInputSnapshot } from "./snapshot";

type StudyWithRefs = SimulationStudy & { revision: ModelRevision & { model: Model }; material: Material | null };

/** Server-side re-validation of a stored study against its revision, material and project requirements. */
export async function validateStoredStudy(study: StudyWithRefs) {
  const criteriaParsed = criterionSchema.array().safeParse(study.criteria);
  const criteria: Criterion[] = criteriaParsed.success ? normaliseCriteria(criteriaParsed.data) : [];
  const requirementIds = study.revision.model.projectId
    ? (await db.requirement.findMany({ where: { projectId: study.revision.model.projectId }, select: { id: true } })).map((r) => r.id)
    : [];
  const { issues, config } = studySetupIssues({
    type: study.type,
    config: study.config,
    criteria,
    material: study.material,
    revision: { status: study.revision.status, feaEligible: study.revision.feaEligible, allFaces: allFaceTags(parsePartTree(study.revision.partTree)) },
    requirementIds,
  });
  if (!criteriaParsed.success) issues.unshift({ level: "error", message: "Stored acceptance criteria are invalid." });
  return { issues, config, criteria };
}

/** Validate, snapshot and enqueue. Returns issues (and no job) when the setup has errors. */
export async function submitStudy(study: StudyWithRefs, userId: string): Promise<{ issues: SetupIssue[]; jobId?: string; inputHash?: string }> {
  const { issues, config, criteria } = await validateStoredStudy(study);
  const sourceFile = await db.storedFile.findUnique({ where: { id: study.revision.sourceFileId } });
  if (!sourceFile) issues.unshift({ level: "error", message: "The revision's source file is missing." });
  if (issues.some((i) => i.level === "error") || !config || !study.material || !sourceFile) return { issues };

  const { snapshot, hash } = buildInputSnapshot({
    study,
    revision: study.revision,
    sourceFile,
    material: study.material,
    config,
    criteria,
  });
  const job = await db.simulationJob.create({
    data: {
      studyId: study.id,
      status: "QUEUED",
      inputSnapshot: snapshot,
      inputHash: hash,
      submittedById: userId,
    },
  });
  return { issues, jobId: job.id, inputHash: hash };
}
