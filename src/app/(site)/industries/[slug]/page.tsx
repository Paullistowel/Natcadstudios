import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { LANDING_ONLY } from "@/content/film";
import { getPublicModel, getPublicResult, safe } from "@/components/site/data";
import { IndustryDetail } from "@/components/site/inner/industry/detail";
import type { Sector } from "@/components/site/inner/sectors/blocks";

export const dynamic = "force-dynamic";

/** The public demonstration part whose recorded solver result appears on the sector page. */
const FIELD_MODEL: Record<string, string> = {
  agriculture: "demo-implement-mount",
  "robotics-automation": "demo-gripper-finger",
  "energy-power": "demo-heat-sink",
};

async function getIndustry(slug: string) {
  return db.industry.findFirst({ where: { slug, published: true } });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const i = await getIndustry((await params).slug).catch(() => null);
  return i ? { title: i.name, description: i.summary } : { title: "Industry not found" };
}

async function fieldFor(slug: string | undefined): Promise<Sector["field"]> {
  if (!slug) return null;
  const model = await getPublicModel(slug);
  const result = model ? await getPublicResult(model.id) : null;
  return model && result?.fieldFileId ? { model, result, fileId: result.fieldFileId } : null;
}

export default async function IndustryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const industry = await getIndustry(slug);
  if (!industry) notFound();

  const [projects, field, materials] = await Promise.all([
    db.portfolioProject.findMany({ where: { industry: slug, published: true, slug: { notIn: LANDING_ONLY } }, orderBy: { sortOrder: "asc" }, select: { slug: true, title: true, designation: true } }),
    safe(() => fieldFor(FIELD_MODEL[slug]), null),
    slug === "materials"
      ? safe(() => db.material.findMany({ where: { source: { contains: "handbook" } }, orderBy: { densityKgM3: "asc" }, select: { name: true, category: true, densityKgM3: true, youngsModulusMpa: true } }), [])
      : [],
  ]);

  return (
    <IndustryDetail
      s={{
        slug, name: industry.name, summary: industry.summary, body: industry.body, useCases: industry.useCases, simulationTypes: industry.simulationTypes,
        workflow: industry.workflow, projects, field,
        materials: materials.map((m) => ({ name: m.name, category: m.category, density: m.densityKgM3, modulus: m.youngsModulusMpa })),
      }}
    />
  );
}
