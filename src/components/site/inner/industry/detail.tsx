import "@/components/site/landing/landing.css";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { MODELS, model, render } from "@/content/models";
import { still, STILLS } from "@/content/film";
import { INDUSTRIES } from "@/lib/taxonomy";
import { cn } from "@/components/ui/cn";
import { BeamDiagram, FieldPasses, RackElevation } from "@/components/site/inner/diagrams";
import { MaterialChart } from "@/components/site/inner/material-chart";
import { Beat, Scene } from "@/components/site/inner/scene";
import { FieldTurntable } from "@/components/site/inner/turn";
import { classify, FieldCaption, type Sector } from "@/components/site/inner/sectors/blocks";
import { Prose } from "@/components/site/primitives";
import { ProgressRail, Spotlight } from "@/components/site/landing/effects";
import { DrawList, IndustryHeroMotion, WordReveal } from "./motion";

/*
 * Industry page, in the landing page's language: a dark hero on a honeycomb with the sector's picture in a large
 * hexagon, then overview, our parts for the sector, analysis, recorded evidence, delivery steps and related work.
 */

type Visual = { kind: "image"; src: string; alt: string; fit?: string } | { kind: "drawing"; node: React.ReactNode };
const pic = (id: Parameters<typeof still>[0], fit?: string): Visual => ({ kind: "image", src: still(id, 1920), alt: STILLS[id], fit });
const part = (slug: string): Visual => ({ kind: "image", src: render(slug, "dark", 1600), alt: `${model(slug).name}, CAD render`, fit: "object-contain scale-[1.18]" });

const VISUAL: Record<string, Visual> = {
  aerospace: pic("chimera-render", "object-[58%_50%]"),
  "mechanical-manufacturing": pic("gearset-low"),
  biomedical: pic("reel-prosthesis", "object-[45%_50%]"),
  agriculture: { kind: "drawing", node: <FieldPasses className="size-full text-[#7fa79a]/70" /> },
  "robotics-automation": part("scissor-linkage-assembly"),
  "energy-power": part("lp-turbine-wheel"),
  materials: part("turbofan-fan-blade"),
  "civil-structural": { kind: "drawing", node: <BeamDiagram className="size-full text-[#a9c0cf]" /> },
  "automotive-transport": part("tail-gearbox"),
  "networking-infrastructure": { kind: "drawing", node: <RackElevation className="size-full text-[#a9c0cf]" /> },
};

/** Parts from our own models that are typical of the sector: those filed under it first, then those that apply to it. */
function partsFor(slug: string) {
  const own = MODELS.filter((m) => m.industry === slug), also = MODELS.filter((m) => m.industry !== slug && m.alsoIndustries?.includes(slug));
  return [...own.filter((m) => m.kind === "subassembly"), ...own.filter((m) => m.kind !== "subassembly"), ...also].slice(0, 8);
}

const HEX = "polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)";
const COMB = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="69.28" height="120"><path d="M34.64 0L69.28 20L69.28 60L34.64 80L0 60L0 20ZM34.64 80L34.64 120" fill="none" stroke="#c8d6e2" stroke-opacity="0.09" stroke-width="1"/></svg>')}")`;

function Eyebrow({ n, children, dark }: { n: string; children: React.ReactNode; dark?: boolean }) {
  return <p className={cn("lp-eyebrow", dark ? "text-white/75" : "text-ink-2")}><span className="hex-dot" style={{ color: "var(--cta)" }} /><span className="n">{n}</span>{children}</p>;
}

function Hero({ s, index, parts }: { s: Sector; index: number; parts: ReturnType<typeof partsFor> }) {
  const v = VISUAL[s.slug] ?? { kind: "drawing" as const, node: <BeamDiagram className="size-full text-[#a9c0cf]" /> };
  const i = s.name.indexOf(" & ");
  const lines = i < 0 ? [s.name] : [s.name.slice(0, i) + " &", s.name.slice(i + 3)];
  const sats = parts.slice(0, 3);
  return (
    <section aria-labelledby="ind-h1" data-header-theme="dark" className="bleed relative overflow-hidden bg-[#081015] text-white">
      <IndustryHeroMotion className="relative">
        <div aria-hidden data-comb className="pointer-events-none absolute -inset-y-[20%] inset-x-0 [mask-image:radial-gradient(ellipse_70%_70%_at_70%_45%,#000_30%,transparent_80%)]" style={{ backgroundImage: COMB }} />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_45%_60%_at_72%_48%,#16212a,transparent_75%)]" />
        <div className="lp-wrap relative grid min-h-[100svh] items-center gap-x-10 gap-y-12 pb-[calc(var(--bar)+48px)] pt-[calc(var(--header-h)+72px)] lg:grid-cols-12 lg:pb-20 lg:pt-[calc(var(--header-h)+24px)]">
          <div className="lg:col-span-5">
            <Link data-up href="/industries" className="inline-flex min-h-11 items-center gap-2 text-[15px] text-white/70 transition-colors hover:text-white"><ArrowLeft className="size-4" aria-hidden />Industries</Link>
            <div data-up className="mt-6"><Eyebrow n={`${String(index + 1).padStart(2, "0")} / ${String(INDUSTRIES.length).padStart(2, "0")}`} dark>Industry</Eyebrow></div>
            <h1 id="ind-h1" className="mt-6 text-[clamp(2.8rem,5.4vw,6.4rem)] font-medium leading-[0.96] tracking-[-0.05em]">
              {lines.map((l, k) => <span key={l} data-line className="block overflow-hidden pb-[0.06em]"><span className={cn("block", k > 0 && "text-white/60")}>{l}</span></span>)}
            </h1>
            <p data-up className="mt-7 max-w-[44ch] text-[clamp(1.05rem,1.25vw,1.3rem)] leading-[1.5] text-white/80">{s.summary}</p>
            <div data-up className="mt-9 flex flex-wrap gap-3">
              <Link href="/commission" className="lp-btn lp-btn-main">Submit a brief <ArrowRight className="size-[18px]" aria-hidden /></Link>
              {s.projects.length > 0 && <a href="#ind-work" className="lp-btn lp-btn-line">Related work</a>}
            </div>
          </div>
          <div className="relative [perspective:1600px] lg:col-span-7">
            <div data-cluster className="relative mx-auto aspect-[1/1.05] w-full max-w-[min(640px,64svh)] [transform-style:preserve-3d]">
              <div data-cell className="absolute inset-[6%_8%_6%_8%]">
                <div className="absolute inset-0 overflow-hidden bg-[#0c151b]" style={{ clipPath: HEX }}>
                  {v.kind === "image"
                    ? <Image src={v.src} alt={v.alt} fill priority sizes="(min-width: 1024px) 46vw, 90vw" className={cn("object-cover", v.fit)} />
                    : <div className="absolute inset-[16%]">{v.node}</div>}
                  <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_70%_70%_at_50%_45%,transparent_55%,rgb(8_16_21/0.6)_100%)]" />
                </div>
                <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                  <polygon data-outline points="50,0 100,25 100,75 50,100 0,75 0,25" pathLength={1} strokeDasharray="1" fill="none" stroke="rgb(255 255 255 / 0.7)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
              {sats.map((m, k) => (
                <Link key={m.slug} data-cell href={`/studio/${m.slug}`} aria-label={`${m.name}: open in the Studio`} className={cn("group absolute w-[23%] bg-[#091117]", ["right-[-2%] top-[2%]", "bottom-[0%] left-[-3%]", "bottom-[4%] right-[1%]"][k])} style={{ clipPath: HEX, aspectRatio: "0.866" }}>
                  <Image src={render(m.slug, "dark", 800)} alt="" fill sizes="160px" className="scale-[1.2] object-cover opacity-80 transition-[transform,opacity] duration-700 group-hover:scale-[1.35] group-hover:opacity-100" />
                  <span className="absolute inset-x-[12%] bottom-[22%] text-center text-[11px] font-medium leading-tight text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100">{m.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </IndustryHeroMotion>
    </section>
  );
}

function Overview({ s }: { s: Sector }) {
  return (
    <section aria-labelledby="ind-overview" className="bleed bg-white">
      <div className="lp-wrap lp-sec">
        <Eyebrow n="01">Overview</Eyebrow>
        <h2 id="ind-overview" className="sr-only">Overview</h2>
        <WordReveal text={s.body.split(/\n\n+/)[0]} className="mt-8 max-w-[34ch] text-[clamp(1.8rem,3.3vw,3.8rem)] font-medium leading-[1.1] tracking-[-0.04em] text-ink" />
        {s.body.split(/\n\n+/).length > 1 && <Prose text={s.body.split(/\n\n+/).slice(1).join("\n\n")} className="mt-8 !max-w-[60ch] !text-[17px]" />}
        <div className="mt-20 grid gap-x-[5vw] gap-y-10 lg:mt-28 lg:grid-cols-12">
          <div className="lg:col-span-4"><h3 className="lp-h3">What we take on</h3><p className="mt-4 max-w-[34ch] text-[17px] leading-[1.55] text-ink-2">Typical work in this sector. Each item can be scoped on its own or as part of a larger programme.</p></div>
          <DrawList items={s.useCases} numbered className="lg:col-span-8" />
        </div>
      </div>
    </section>
  );
}

function Parts({ parts }: { parts: ReturnType<typeof partsFor> }) {
  if (parts.length < 2) return null;
  return (
    <section aria-labelledby="ind-parts" className="bleed bg-[#f3f2ef]">
      <div className="lp-wrap lp-sec">
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7"><Eyebrow n="02">From our models</Eyebrow><h2 id="ind-parts" className="lp-h2 mt-6">Parts typical of the sector</h2></div>
          <p className="lp-lead max-w-[42ch] text-ink-2 lg:col-span-5">Components we have modelled ourselves. Each opens in the Studio, where you can turn, section and measure it.</p>
        </div>
        <ul className="mt-14 grid grid-cols-2 gap-3 sm:gap-4 lg:mt-20 lg:grid-cols-4">
          {parts.map((m, k) => (
            <li key={m.slug} className={cn(k === 0 && "col-span-2 row-span-2")}>
              <Link href={`/studio/${m.slug}`} className="group relative block h-full overflow-hidden rounded-[var(--round)] bg-[#091117]">
                <span className={cn("relative block", k === 0 ? "aspect-square" : "aspect-[4/3.4]")}>
                  <Image src={render(m.slug, k === 0 ? "dark" : "dark", k === 0 ? 1600 : 800)} alt={`${m.name}, CAD render`} fill sizes={k === 0 ? "(min-width: 1024px) 46vw, 92vw" : "(min-width: 1024px) 23vw, 46vw"} className="object-cover transition-transform duration-[1200ms] ease-[var(--ease-out)] group-hover:scale-[1.06]" />
                </span>
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-[#091117] via-[#091117]/70 to-transparent px-4 pb-4 pt-12 text-white sm:px-5">
                  <span><span className="block font-mono text-[11px] text-white/50">{m.partNumber}</span><span className={cn("block font-medium tracking-[-0.02em]", k === 0 ? "text-[clamp(1.2rem,1.8vw,1.8rem)]" : "text-[15px]")}>{m.name}</span></span>
                  <ArrowUpRight className="size-5 shrink-0 text-white/60 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Analysis({ s, n }: { s: Sector; n: string }) {
  const { platform, people } = classify(s.simulationTypes);
  if (!platform.length && !people.length) return null;
  const groups = [["On the platform", "Run on our solver workers, with recorded inputs and limits.", platform], ["Engineer-delivered", "Set up and reviewed by an engineer, using specialist tools.", people]] as const;
  return (
    <section aria-labelledby="ind-analysis" data-header-theme="dark" className="bleed relative overflow-hidden bg-[#0c0e10] text-white">
      <div className="lp-wrap lp-sec">
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7"><Eyebrow n={n} dark>Analysis</Eyebrow><h2 id="ind-analysis" className="lp-h2 mt-6">Analysis available</h2></div>
          <p className="lp-lead max-w-[42ch] text-white/70 lg:col-span-5">Studies are scoped to the ways a part is likely to fail. Every result states its inputs and its limits.</p>
        </div>
        <div className="mt-14 grid gap-4 lg:mt-20 lg:grid-cols-2 lg:gap-5">
          {groups.map(([t, d, items]) => items.length > 0 && (
            <Spotlight key={t} as="article" className="rounded-[14px] bg-[#16191d] p-6 ring-1 ring-inset ring-white/[0.07] sm:p-8 lg:p-10">
              <h3 className="text-[clamp(1.5rem,2vw,2.2rem)] font-medium tracking-[-0.04em]">{t}</h3>
              <p className="mt-3 max-w-[40ch] text-[16px] leading-[1.55] text-white/60">{d}</p>
              <ul className="mt-8">{items.map((x) => <li key={x} className="flex items-start gap-3 border-t border-white/10 py-3.5 text-[16px] leading-[1.45] text-white/85"><span className="hex-dot mt-1.5 shrink-0 !h-[9px] !w-2 text-white/40" />{x}</li>)}</ul>
            </Spotlight>
          ))}
        </div>
      </div>
    </section>
  );
}

function Workflow({ s, n }: { s: Sector; n: string }) {
  if (!s.workflow.length) return null;
  return (
    <section aria-labelledby="ind-flow" className="bleed bg-white">
      <div className="lp-wrap lp-sec grid gap-x-[6vw] gap-y-12 lg:grid-cols-12">
        <div className="lg:col-span-4"><div className="lg:sticky lg:top-[calc(var(--header-h)+5vh)]">
          <Eyebrow n={n}>Delivery</Eyebrow>
          <h2 id="ind-flow" className="lp-h2 mt-6">How we deliver this</h2>
          <Link href="/process" className="lp-btn lp-btn-ink mt-8">Our process</Link>
        </div></div>
        <ProgressRail className="lg:col-span-8"><ol>
          {s.workflow.map((w, i) => (
            <li key={w} className="grid grid-cols-[40px_1fr] gap-x-6 py-7 md:gap-x-10 lg:py-9">
              <span className="hex lp-step relative bg-ink text-white">{String(i + 1).padStart(2, "0")}</span>
              <p className="pt-2 text-[clamp(1.1rem,1.5vw,1.5rem)] font-medium leading-[1.3] tracking-[-0.025em] text-ink">{w}</p>
            </li>
          ))}
        </ol></ProgressRail>
      </div>
    </section>
  );
}

function Work({ s, n }: { s: Sector; n: string }) {
  if (!s.projects.length) return null;
  return (
    <section id="ind-work" aria-labelledby="ind-work-h" className="bleed scroll-mt-[var(--header-h)] bg-[#f3f2ef]">
      <div className="lp-wrap lp-sec">
        <Eyebrow n={n}>Work</Eyebrow>
        <h2 id="ind-work-h" className="lp-h2 mt-6">Related projects</h2>
        <ul className="mt-12 lg:mt-16">
          {s.projects.map((p, i) => (
            <li key={p.slug} className="border-t border-ink/15 last:border-b">
              <Link href={`/work/${p.slug}`} className="group grid min-h-[84px] grid-cols-[2.5rem_1fr_auto] items-center gap-x-4 py-4 transition-[padding] duration-300 hover:pl-3 lg:min-h-[104px]">
                <span className="font-mono text-[13px] text-mist">{String(i + 1).padStart(2, "0")}</span>
                <span><span className="block text-[clamp(1.3rem,2.2vw,2.4rem)] font-medium tracking-[-0.035em] text-ink transition-colors duration-200 group-hover:text-[var(--cta)]">{p.title}</span>{p.designation === "SYNTHETIC_DEMO" && <span className="mt-1 block text-[13px] text-mist">Demonstration project</span>}</span>
                <span className="grid size-11 place-items-center rounded-full border border-ink/20 transition-colors duration-300 group-hover:border-[var(--cta)] group-hover:bg-[var(--cta)] group-hover:text-white"><ArrowUpRight className="size-5" aria-hidden /></span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Next({ slug }: { slug: string }) {
  const at = INDUSTRIES.findIndex((i) => i.slug === slug);
  const next = INDUSTRIES[(at + 1) % INDUSTRIES.length];
  return (
    <section aria-label="Next industry" data-header-theme="dark" className="bleed relative overflow-hidden bg-[#081015] text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_60%_80%_at_80%_50%,#000_20%,transparent_75%)]" style={{ backgroundImage: COMB }} />
      <div className="lp-wrap relative grid gap-10 py-20 lg:grid-cols-12 lg:items-end lg:py-28">
        <Link href={`/industries/${next.slug}`} className="group lg:col-span-8">
          <span className="lp-eyebrow text-white/60"><span className="hex-dot" style={{ color: "var(--cta)" }} />Next industry</span>
          <span className="mt-5 flex items-center gap-5 text-[clamp(2.4rem,5.6vw,6.6rem)] font-medium leading-[0.98] tracking-[-0.05em]">{next.name}<ArrowRight className="size-[0.6em] shrink-0 transition-transform duration-500 ease-[var(--ease-out)] group-hover:translate-x-3" aria-hidden /></span>
        </Link>
        <div className="lg:col-span-4 lg:pb-3">
          <p className="max-w-[36ch] text-[17px] leading-[1.55] text-white/75">Working in this sector? Send a short brief and an engineer will reply with questions or a proposal.</p>
          <Link href="/commission" className="lp-btn lp-btn-main mt-6">Submit a brief <ArrowRight className="size-[18px]" aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}

export function IndustryDetail({ s }: { s: Sector }) {
  const index = Math.max(0, INDUSTRIES.findIndex((i) => i.slug === s.slug));
  const parts = partsFor(s.slug);
  let n = parts.length >= 2 ? 2 : 1;
  const num = () => String(++n).padStart(2, "0");
  const analysisN = num(), evidenceN = s.field ? num() : "", materialsN = s.materials.length ? num() : "", flowN = num(), workN = num();
  return (
    <div className="lp">
      <Hero s={s} index={index} parts={parts} />
      <Overview s={s} />
      <Parts parts={parts} />
      <Analysis s={s} n={analysisN} />
      {s.field && (
        <>
          <section aria-labelledby="ind-evidence" className="bleed bg-white">
            <div className="lp-wrap pt-[clamp(76px,9.5vw,176px)]">
              <Eyebrow n={evidenceN}>Evidence</Eyebrow>
              <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end">
                <h2 id="ind-evidence" className="lp-h2 lg:col-span-7">A recorded result</h2>
                <p className="lp-lead max-w-[42ch] text-ink-2 lg:col-span-5">A solver field from our own engine, on a demonstration part. Scroll to turn it.</p>
              </div>
            </div>
          </section>
          <Scene dark={false} ground="bg-[radial-gradient(ellipse_70%_70%_at_40%_50%,#eef2f5,#cdd8e0)]" backdrop={<FieldTurntable fileId={s.field.fileId} from={-50} to={110} tilt={22} at={[-0.14, 0]} atNarrow={[0, 0.18]} size={0.86} />}>
            <Beat at="br" tall><FieldCaption f={s.field} title={s.field.model.name} className="[--glass-fill:rgb(255_255_255/0.74)]" /></Beat>
          </Scene>
        </>
      )}
      {s.materials.length > 0 && (
        <section aria-labelledby="ind-materials" className="bleed bg-white">
          <div className="lp-wrap lp-sec grid gap-x-10 gap-y-10 lg:grid-cols-12">
            <div className="lg:col-span-4"><Eyebrow n={materialsN}>Materials</Eyebrow><h2 id="ind-materials" className="lp-h2 mt-6">Stiffness against weight</h2><p className="mt-5 max-w-[34ch] text-[17px] leading-[1.55] text-ink-2">Handbook values from our material library, used as the starting point for selection.</p></div>
            <div className="lg:col-span-8"><MaterialChart rows={s.materials} /></div>
          </div>
        </section>
      )}
      <Workflow s={s} n={flowN} />
      <Work s={s} n={workN} />
      <Next slug={s.slug} />
    </div>
  );
}
