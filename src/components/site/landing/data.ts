import "server-only";
import { db } from "@/lib/db";
import { getPublicModel, getPublicResult, safe } from "@/components/site/data";

/**
 * Read model for the landing page. PUBLIC solver results only. It can be missing, and the
 * section that needs it is then left out: nothing is ever substituted for a real result.
 */
export type Criterion = { metric: string; comparator: string; threshold: number; unit: string; value: number; status: string };
export type Evidence = {
  fileId: string; slug: string; name: string; ownership: string; studyName: string;
  material: string | null; solver: string | null; mesher: string | null; elementType: string; elements: number; nodes: number;
  load: string | null; fixing: string | null; criteria: Criterion[];
};
const firstLabel = (xs: unknown) => {
  const l = Array.isArray(xs) ? xs.find((x) => x && typeof x.label === "string") : null;
  return l ? String(l.label) : null;
};

/** The public demonstration bracket's recorded result, or null. */
export async function getEvidence(): Promise<Evidence | null> {
  return safe(async (): Promise<Evidence | null> => {
    const m = await getPublicModel("demo-l-bracket");
    const r = m && (await getPublicResult(m.id));
    if (!m || !r?.fieldFileId || r.studyType !== "STATIC_STRUCTURAL") return null;
    const job = await db.simulationJob.findUnique({ where: { id: r.jobId }, select: { study: { select: { config: true } }, result: { select: { criteriaEvaluation: true } } } });
    const cfg = (job?.study.config ?? {}) as { loads?: unknown; constraints?: unknown };
    const crit = job?.result?.criteriaEvaluation;
    return {
      fileId: r.fieldFileId, slug: m.slug, name: m.name, ownership: m.ownership, studyName: r.studyName,
      material: r.materialName, solver: r.solver, mesher: r.mesher, elementType: r.elementType, elements: r.elementCount, nodes: r.nodeCount,
      load: firstLabel(cfg.loads), fixing: firstLabel(cfg.constraints),
      criteria: Array.isArray(crit) ? (crit as unknown as Criterion[]).filter((c) => c && typeof c.value === "number" && typeof c.threshold === "number") : [],
    };
  }, null);
}
