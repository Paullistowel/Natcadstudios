import { db } from "@/lib/db";
import { INDUSTRIES } from "@/lib/taxonomy";
import { LANDING_ONLY } from "@/content/film";
import { Context } from "@/components/site/context";
import { safe } from "@/components/site/data";
import { classify } from "@/components/site/inner/sectors/blocks";
import { IndustriesIndex } from "@/components/site/inner/industry/index-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Industries", description: "Engineering design, simulation and validation across ten industries." };

export default async function IndustriesPage() {
  const [rows, counts] = await Promise.all([
    safe(() => db.industry.findMany({ where: { published: true }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true, summary: true, simulationTypes: true } }), []),
    safe(() => db.portfolioProject.groupBy({ by: ["industry"], where: { published: true, slug: { notIn: LANDING_ONLY } }, _count: { _all: true } }), []),
  ]);
  const order = INDUSTRIES.map((i) => i.slug as string);
  const rank = (slug: string) => (order.includes(slug) ? order.indexOf(slug) : 99);
  const list = [...rows].sort((a, b) => rank(a.slug) - rank(b.slug)).map((r) => {
    const { platform, people } = classify(r.simulationTypes);
    return { slug: r.slug, name: r.name, summary: r.summary, analyses: platform.length + people.length, projects: counts.find((c) => c.industry === r.slug)?._count._all ?? 0 };
  });
  return list.length ? (
    <>
      <IndustriesIndex list={list} />
      <Context
        title="One method, ten sectors"
        lead="Materials, loads and standards change between industries. The way we work does not."
        points={[
          { title: "Understand the use", text: "We start with the operating conditions, interfaces and constraints of your sector." },
          { title: "Model to suit", text: "Geometry follows the manufacturing route, whether machined, moulded, fabricated or printed." },
          { title: "Check what matters", text: "Analysis and tests target the ways that part is likely to fail." },
          { title: "State the limits", text: "Regulated work stays with the responsible authority. We supply models and evidence." },
        ]}
      />
    </>
  ) : <p className="px-5 py-40 text-mist sm:px-8 lg:px-10">Industry pages have not been published yet.</p>;
}
