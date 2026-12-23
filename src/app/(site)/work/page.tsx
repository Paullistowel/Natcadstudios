import { z } from "zod";
import { DISCIPLINES, INDUSTRIES, PROJECT_TYPES } from "@/lib/taxonomy";
import { WorkExplorer, type WorkFilters } from "@/components/site/work/work-explorer";
import { LANDING_ONLY } from "@/content/film";
import { Context } from "@/components/site/context";
import { getPublishedPortfolio, safe } from "@/components/site/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Work", description: "Engineering design projects and platform studies, filterable by industry, discipline and project type." };

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const FilterSchema = z.object({
  q: z.preprocess(one, z.string().max(100).catch("")).default(""),
  industry: z.preprocess(one, z.enum(INDUSTRIES.map((i) => i.slug) as [string, ...string[]]).catch("")).default(""),
  discipline: z.preprocess(one, z.enum(DISCIPLINES as unknown as [string, ...string[]]).catch("")).default(""),
  type: z.preprocess(one, z.enum(PROJECT_TYPES.map((t) => t.key) as [string, ...string[]]).catch("")).default(""),
});

export default async function WorkPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const initial: WorkFilters = FilterSchema.parse(await searchParams);
  const items = (await safe(() => getPublishedPortfolio(), [])).filter((p) => !LANDING_ONLY.includes(p.slug));

  return (
    <>
    <WorkExplorer
        key={JSON.stringify(initial)}
        items={items.map((p) => ({ slug: p.slug, title: p.title, summary: p.summary, industry: p.industry, disciplines: p.disciplines, projectTypes: p.projectTypes, designation: p.designation, modelSlug: p.model?.visibility === "PUBLIC" ? p.model.slug : null }))}
        initial={initial}
      />
      <Context
        title="About these projects"
        lead="These are our own designs, published to show how we model and document. Client work stays private unless the client agrees to publish it."
        points={[
          { title: "Real geometry", text: "Every project comes from its CAD file, so the parts you see are the parts we modelled." },
          { title: "Open to inspect", text: "Turn, section, measure and explode any model in the Studio." },
          { title: "Clear status", text: "Each record says what has been analysed or tested, and what has not." },
        ]}
      />
    </>
  );
}
