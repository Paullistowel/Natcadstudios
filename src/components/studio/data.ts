import type { JobDTO, MaterialDTO, ModelDTO, RevisionDTO, StudyDTO } from "@/lib/models/dto";

export const MODES = ["VIEW", "DESIGN", "SIMULATE", "TEST", "VALIDATE", "RESULTS"] as const;
export type Mode = (typeof MODES)[number];

export type StudioStudy = StudyDTO & { materialName: string | null; jobs: JobDTO[] };

export type StudioRequirement = { id: string; code: string; title: string; metric: string | null; comparator: string | null; threshold: number | null; unit: string | null };

export type StudioTestPlan = {
  id: string;
  title: string;
  status: string;
  objective: string | null;
  method: string | null;
  clientVisible: boolean;
  cases: {
    id: string;
    code: string;
    title: string;
    acceptanceCriteria: string;
    requirement: string | null;
    latest: { result: string; measuredValue: number | null; unit: string | null; performedAt: string } | null;
    recordCount: number;
  }[];
};

export type StudioCheck = {
  id: string;
  name: string;
  category: string;
  source: string;
  status: string;
  requirement: string | null;
  measuredValue: number | null;
  threshold: number | null;
  comparator: string | null;
  unit: string | null;
  evidence: string | null;
  evaluatedAt: string | null;
  related: boolean;
  clientVisible: boolean;
};

export type WorkerStatus = { online: boolean; lastSeenAt: string | null; capabilities: Record<string, unknown> | null };

export type StudioData = {
  model: ModelDTO;
  project: { id: string; code: string; name: string } | null;
  revisions: RevisionDTO[];
  studies: StudioStudy[];
  materials: MaterialDTO[];
  requirements: StudioRequirement[];
  testPlans: StudioTestPlan[] | null;
  checks: StudioCheck[] | null;
  user: { id: string; name: string; role: string } | null;
  perms: { canEdit: boolean; isTeam: boolean; projectMember: boolean };
  worker: WorkerStatus;
  initial: { rev: number | null; mode: Mode | null; job: string | null };
};
