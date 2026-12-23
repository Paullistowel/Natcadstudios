import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser, isStaff } from "@/lib/auth/session";
import { modelsVisibleWhere } from "@/lib/models/access";
import { parseBbox } from "@/lib/models/types";
import { findModel } from "@/content/models";
import { StudioIndexView, type IndexModel, type Solved } from "@/components/studio/index-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Studio", description: "Inspect engineering models, simulation results and validation evidence in the Natcadstudios Studio." };

type Row = Awaited<ReturnType<typeof loadRows>>[number];

async function loadRows(where: Prisma.ModelWhereInput) {
  return db.model.findMany({
    where,
    orderBy: [{ name: "asc" }],
    include: { revisions: { orderBy: { revision: "desc" }, take: 1, select: { bbox: true, status: true } }, project: { select: { code: true } } },
  });
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Model → its latest solved result per analysis, restricted to studies the visitor may see: public demos only count
 * released (`clientVisible`) studies; workspace models count all studies for staff and released ones for clients
 * (same rule as the Studio itself). Values come straight from `simulation_results`.
 */
async function solvedByModel(modelIds: string[], releasedOnly: boolean) {
  const map = new Map<string, Solved[]>();
  if (modelIds.length === 0) return map;
  const studies = await db.simulationStudy.findMany({
    where: { revision: { modelId: { in: modelIds } }, jobs: { some: { status: "SUCCEEDED" } }, ...(releasedOnly ? { clientVisible: true } : {}) },
    select: {
      type: true,
      revision: { select: { modelId: true } },
      jobs: { where: { status: "SUCCEEDED" }, orderBy: { finishedAt: "desc" }, take: 1, select: { id: true, result: { select: { maxVonMisesMpa: true, metrics: true } } } },
    },
  });
  for (const s of studies) {
    const job = s.jobs[0];
    const m = (job?.result?.metrics ?? {}) as Record<string, unknown>;
    const value = s.type === "THERMAL_STEADY" ? num(m.max_temperature_c) : s.type === "MODAL" ? num(m.first_frequency_hz) : num(job?.result?.maxVonMisesMpa);
    const list = map.get(s.revision.modelId) ?? [];
    list.push({ type: s.type, jobId: job.id, value });
    map.set(s.revision.modelId, list);
  }
  return map;
}

function toIndex(m: Row, solved: Map<string, Solved[]>): IndexModel {
  const reg = findModel(m.slug);
  return {
    slug: m.slug,
    name: m.name,
    number: reg?.partNumber ?? null,
    group: reg?.group ?? null,
    lead: reg?.kind === "subassembly",
    render: reg ? { src: reg.renders.cut.src, srcSet: reg.renders.cut.srcSet, small: reg.renders.cut.small, width: reg.renders.cut.width, height: reg.renders.cut.height } : null,
    size: parseBbox(m.revisions[0]?.bbox)?.size ?? null,
    status: m.revisions[0]?.status ?? null,
    project: m.project?.code ?? null,
    demo: m.ownership === "SYNTHETIC_DEMO",
    solved: solved.get(m.id) ?? [],
  };
}

export default async function StudioIndex() {
  const user = await getCurrentUser();
  const visible = modelsVisibleWhere(user);
  const [publicModels, ownModels] = await Promise.all([
    loadRows({ visibility: "PUBLIC", projectId: null }),
    user ? loadRows({ AND: [visible, { NOT: { visibility: "PUBLIC", projectId: null } }] }) : Promise.resolve([] as Row[]),
  ]);
  const [publicSolved, ownSolved] = await Promise.all([
    solvedByModel(publicModels.map((m) => m.id), true),
    solvedByModel(ownModels.map((m) => m.id), !isStaff(user)),
  ]);
  return <StudioIndexView models={publicModels.map((m) => toIndex(m, publicSolved))} own={user ? ownModels.map((m) => toIndex(m, ownSolved)) : null} client={user?.role === "CLIENT"} />;
}
