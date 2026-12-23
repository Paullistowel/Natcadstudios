import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { db } from "@/lib/db";
import { DESIGNATION, OWNERSHIP, PROJECT_TYPES, industryName } from "@/lib/taxonomy";
import { MODELS } from "@/content/models";
import { PROJECT_SHOT, SCREENS } from "@/content/film";
import { FilmLoop } from "@/components/brand/film-loop";
import { FilmScroll } from "@/components/brand/film-scroll";
import { Glass } from "@/components/brand/glass";
import { ButtonLink } from "@/components/ui/button";
import { DemoLabel } from "@/components/ui/status";
import { cn } from "@/components/ui/cn";
import { Action, BackLink, Disclosure, Prose, SolverDisclaimer } from "@/components/site/primitives";
import { Beat, Hero, Scene } from "@/components/site/inner/scene";
import { FieldTurntable, Turntable } from "@/components/site/inner/turn";
import { FullFilm } from "@/components/site/landing/full-film";
import { ProjectMedia } from "@/components/site/work/project-media";
import { isHelicopter, projectModel } from "@/components/site/work/figure";
import { PartRegister } from "@/components/site/work/part-register";
import { SolverRecord, metricsFrom } from "@/components/site/work/solver-results";
import { getPublicResult, resolvePortfolioModel, type PublicResult } from "@/components/site/data";

export const dynamic = "force-dynamic";

async function getProject(slug: string) {
  return db.portfolioProject.findFirst({ where: { slug, published: true } });
}
type Project = NonNullable<Awaited<ReturnType<typeof getProject>>>;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProject((await params).slug).catch(() => null);
  return p ? { title: p.title, description: p.summary } : { title: "Project not found" };
}

function designationText(p: Project) {
  const d = DESIGNATION[p.designation as keyof typeof DESIGNATION] ?? p.designation;
  return p.designation === "CLIENT" && p.clientName ? `${d}, ${p.clientName}` : d;
}

const typeLabels = (p: Project) => p.projectTypes.map((k) => PROJECT_TYPES.find((t) => t.key === k)?.label ?? k);

/** The project record: facts in view, narrative behind disclosures, then the next step. */
function Record({ p, facts, result }: { p: Project; facts: [string, string][]; result?: PublicResult | null }) {
  const story = [["Requirement", p.problem], ["Approach", p.approach], ["Testing", p.testing], ["Status", p.findings]].filter((s): s is [string, string] => Boolean(s[1]));
  return (
    <section className="relative grid gap-x-8 gap-y-14 bg-paper px-5 py-16 sm:px-8 lg:grid-cols-12 lg:px-10 lg:py-28">
      <div className="lg:col-span-5">
        <h2 className="text-[clamp(2.4rem,5.2vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.055em] text-ink">Project record</h2>
        <dl className="mt-10 max-w-[480px] text-[15px]">
          {facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid grid-cols-[8.5rem_1fr] gap-3 border-t border-ink/20 py-2.5"><dt className="text-mist">{k}</dt><dd className="text-ink">{v}</dd></div>)}
        </dl>
        <div className="mt-10"><Action href="/commission">Discuss a similar project</Action></div>
      </div>
      <div className="lg:col-span-6 lg:col-start-7">
        {result && <Disclosure title="Solver record" open><SolverRecord result={result} /></Disclosure>}
        <div className="mb-10">{story.map(([t, text]) => <div key={t} className="grid gap-x-8 gap-y-2 border-t border-ink/20 py-6 sm:grid-cols-[9rem_1fr]"><h3 className="text-[18px] font-medium tracking-[-0.025em] text-ink">{t}</h3><Prose text={text} className="!text-[17px]" /></div>)}</div>
        {p.deliverables.length > 0 && <Disclosure title="Deliverables" open><ul>{p.deliverables.map((d) => <li key={d} className="border-t border-line py-2.5 text-[16px] text-ink-2">{d}</li>)}</ul></Disclosure>}
      </div>
    </section>
  );
}

/** The aircraft: separated, down to its gears, assembled again, then every released drawing. */
async function Helicopter({ p }: { p: Project }) {
  const inStudio = (await db.model.findMany({ where: { visibility: "PUBLIC", slug: { in: MODELS.map((m) => m.slug) } }, select: { slug: true } })).map((m) => m.slug);
  const Cap = ({ title, code, children }: { title: string; code?: string; children?: React.ReactNode }) => (
    <Glass className="max-w-[400px] p-6 lg:p-7">{code && <p className="mb-2 font-mono text-[12.5px]">{code}</p>}<h2 className="text-[clamp(1.8rem,2.9vw,3rem)] font-medium leading-[0.96] tracking-[-0.05em]">{title}</h2>{children && <p className="mt-3 text-[15px] leading-[1.45]">{children}</p>}</Glass>
  );
  return (
    <>
      <div data-header-theme="dark">
        <FilmScroll sequence={["explode", "gears", "assemble"]} priority className="bleed theme-night [--glass-fill:rgb(10_18_26/0.7)] [&>div:first-child]:-ml-[var(--rail)]">
          <Hero>
            <div className="text-white"><BackLink href="/work" className="mb-4">Work</BackLink><h1 className="max-w-[12ch] text-[clamp(3.4rem,10vw,12rem)] font-medium leading-[0.82] tracking-[-0.065em]">{p.title}</h1></div>
            <Glass className="w-full max-w-[460px] p-6 lg:p-7"><p className="text-[17px] font-medium leading-[1.35] tracking-[-0.015em]">{p.summary}</p><div className="mt-5"><FullFilm /></div></Glass>
          </Hero>
          <Beat at="cr"><Cap title="Taken apart">Rotor, drive line, engines and airframe.</Cap></Beat>
          <Beat at="cl" tall><Cap title="Main gearbox" code="CHM-420-000">A planetary stage brings engine speed down to rotor speed.</Cap></Beat>
          <Beat at="br" tall><Cap title="One coordinated design">A computer model. Not a certified aircraft.</Cap></Beat>
        </FilmScroll>
      </div>
      <ProjectMedia slug={p.slug} />
      <section aria-labelledby="register" className="relative bg-paper">
        <h2 id="register" className="px-5 pb-4 pt-16 text-[clamp(2.6rem,7vw,8rem)] font-medium leading-[0.86] tracking-[-0.06em] text-ink sm:px-8 lg:px-10 lg:pt-28">Drawing register</h2>
        <PartRegister inStudio={inStudio} />
      </section>
      <Record p={p} facts={[["Industry", industryName(p.industry)], ["Disciplines", p.disciplines.join(", ")], ["Work", typeLabels(p).join(", ")], ["Designation", designationText(p)]]} />
    </>
  );
}

export default async function WorkProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await getProject(slug);
  if (!p) notFound();
  if (isHelicopter(slug)) return <Helicopter p={p} />;

  const model = await resolvePortfolioModel(p);
  const result = model ? await getPublicResult(model.id, p.featuredJobId) : null;
  const m = projectModel(slug, model?.slug);
  const demo = p.designation === "SYNTHETIC_DEMO";
  const facts: [string, string][] = [["Industry", industryName(p.industry)], ["Disciplines", p.disciplines.join(", ")], ["Work", typeLabels(p).join(", ")], ["Designation", designationText(p)]];
  if (model) facts.push(["Ownership", OWNERSHIP[model.ownership as keyof typeof OWNERSHIP] ?? model.ownership], ["Source format", model.sourceFormat ?? ""]);
  const size: [string, string][] = m ? [["Overall size", `${m.sizeMm.map((n) => Math.round(n).toLocaleString("en-GB")).join(" × ")} mm`], ["Components", String(m.parts)]] : [];
  const src = m?.draco ?? (model?.viewerFileId ? `/api/files/${model.viewerFileId}` : null);
  const place = { at: [0.2, 0] as [number, number], atNarrow: [0, 0.12] as [number, number], size: m && Math.min(m.sizeMm[0], m.sizeMm[1]) < 80 && Math.max(...m.sizeMm) > 600 ? 1.7 : m && m.sizeMm[1] > m.sizeMm[0] * 1.2 ? 0.94 : 1.06 };
  const shot = PROJECT_SHOT[slug];
  const screens = slug === "natcad-platform";
  const night = m?.group === "component" || Boolean(shot) || screens;

  return (
    <>
      <Scene
        dark={night}
        ground={night ? "bg-[#123247]" : m?.group === "medical" ? "bg-[#8fb0c3]" : m ? "bg-[#a9bfcc]" : "bg-[#cfdbe3]"}
        className={night ? "[--glass-fill:rgb(10_18_26/0.62)]" : "[--glass-fill:rgb(255_255_255/0.74)]"}
        backdrop={result?.fieldFileId ? <FieldTurntable fileId={result.fieldFileId} from={-40} to={150} tilt={24} at={[0.22, -0.05]} atNarrow={[0, 0.1]} size={0.72} /> : shot ? <div className="absolute inset-0" style={{ transform: "scale(calc(1 + var(--p) * 0.1))" }}><FilmLoop clip={shot} colour priority sizes="100vw" controls={false} /><div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(15_18_22/0.55),transparent_45%)]" /></div> : screens ? <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_75%_45%,#1b2630,#0a1015_75%)]"><div className="absolute bottom-[30svh] right-[-10%] w-[118%] [perspective:1800px] lg:bottom-auto lg:right-[-4%] lg:top-[16%] lg:w-[64%]"><div className="relative aspect-[16/10] overflow-hidden rounded-[10px] shadow-[0_60px_120px_-40px_rgb(0_0_0/0.8)] ring-1 ring-white/10 [transform:rotateY(-14deg)_rotateX(4deg)]" style={{ transform: "rotateY(calc(-14deg + var(--p) * 10deg)) rotateX(4deg)" }}><Image src={SCREENS.studio.src} alt={SCREENS.studio.alt} fill priority sizes="(min-width: 1024px) 64vw, 100vw" className="object-cover object-top" /></div></div></div> : src ? <Turntable src={src} dark={night} from={-35} to={250} tilt={14} {...place} /> : null}
      >
        <Hero>
          <div className={night ? "text-white" : "text-ink"}><BackLink href="/work" className="mb-4">Work</BackLink><h1 className={cn("max-w-[11ch] font-medium leading-[0.86] tracking-[-0.062em]", p.title.length > 24 ? "text-[clamp(2.6rem,5.8vw,6.6rem)]" : "text-[clamp(3.2rem,8.6vw,10rem)]")}>{p.title}</h1></div>
          <Glass className="w-full max-w-[460px] p-6 lg:p-7">
            <p className="text-[17px] font-medium leading-[1.35] tracking-[-0.015em]">{p.summary}</p>
            {demo && <DemoLabel kind={p.designation} className="mt-4" />}
            {screens && <div className="mt-5"><Link href="/studio" className="inline-flex h-12 items-center gap-2 rounded-[6px] bg-white px-6 text-[15px] font-medium text-ink">Open the live Studio <ArrowUpRight className="size-4" aria-hidden /></Link></div>}
            {model && <div className="mt-5"><ButtonLink href={`/studio/${model.slug}`} size="lg" variant={night ? "inverse" : "primary"}>Open in Studio <ArrowUpRight className="size-4" aria-hidden /></ButtonLink></div>}
          </Glass>
        </Hero>
        <Beat at="cl">
          {result ? (
            <Glass className="w-full max-w-[430px] p-6 lg:p-7">
              <h2 className="mb-4 text-[clamp(1.8rem,2.9vw,3rem)] font-medium leading-[0.96] tracking-[-0.05em]">Recorded result</h2>
              <dl>{metricsFrom(result).slice(0, 3).map((x) => <div key={x.label} className="border-t border-current/20 py-3"><dt className="text-[14px]">{x.label}</dt><dd className={cn("mt-1 font-medium tracking-[-0.045em]", x.value.length > 12 ? "text-[1.15rem] leading-[1.3]" : "text-[2.4rem] leading-none")}>{x.value}{x.unit && <span className="ml-1.5 text-[15px] tracking-normal">{x.unit}</span>}</dd></div>)}</dl>
              <SolverDisclaimer className="mt-2 !text-current" />
            </Glass>
          ) : size.length > 0 ? (
            <Glass className="w-full max-w-[400px] p-6 lg:p-7"><dl className="text-[15px]">{size.map(([k, v], i) => <div key={k} className={cn("flex items-baseline justify-between gap-4 py-2.5", i && "border-t border-current/20")}><dt>{k}</dt><dd className="font-mono text-[14px]">{v}</dd></div>)}</dl></Glass>
          ) : <span />}
        </Beat>
      </Scene>
      <ProjectMedia slug={p.slug} />
      <Record p={p} facts={[...facts, ...size]} result={result} />
    </>
  );
}
