import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { SCREENS, SHOT } from "@/content/film";
import { FilmLoop } from "@/components/brand/film-loop";
import { cn } from "@/components/ui/cn";
import { BackgroundCubesGrid } from "@/components/ui/background-cubes-grid";
import { ContainerScroll, Marquee, ProgressRail, Settle, Spotlight } from "./effects";
import { Reveal } from "./reveal";
import type { Evidence } from "./data";

/** Section index used down the page: hex marker, number, name. */
export function Eyebrow({ n, children, dark }: { n: string; children: React.ReactNode; dark?: boolean }) {
  return <p data-in className={cn("lp-eyebrow", dark ? "text-white/80" : "text-ink-2")}><span className="hex-dot" style={{ color: "var(--cta)" }} /><span className="n">{n}</span>{children}</p>;
}

/* ── Engineering ─────────────────────────────────────────────────────────────────────────────────────────────── */

const ENGINEERING = [
  { t: "Mechanical assemblies", d: "Gearboxes, linkages and drive trains, with every component named and numbered.", href: "/services/assembly-modelling-exploded-views" },
  { t: "Product models", d: "Housings, mechanisms and electronics developed in a single model.", href: "/services/product-design-development" },
  { t: "Technical visualisation", d: "Transparent, sectioned and exploded views taken from the CAD data.", href: "/services/engineering-visualisation" },
  { t: "Simulation", d: "Stress, heat and vibration studies with recorded inputs and limits.", href: "/services/structural-fea" },
];

export function Engineering({ viewer, evidence }: { viewer: React.ReactNode; evidence: Evidence | null }) {
  const peak = evidence?.criteria.find((c) => /mises/.test(c.metric));
  const sf = evidence?.criteria.find((c) => /safety/.test(c.metric));
  return (
    <section aria-labelledby="lp-eng" data-header-theme="dark" className="theme-night relative !bg-[#14171b]">
      <div aria-hidden className="grid-ground pointer-events-none absolute inset-x-0 top-0 h-[90svh]" />
      <Reveal className="lp-wrap lp-sec relative">
        <Eyebrow n="05" dark>CAD and 3D</Eyebrow>
        <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end">
          <h2 id="lp-eng" className="lp-h2 text-white lg:col-span-7">Engineering you can take apart</h2>
          <p className="lp-lead max-w-[44ch] text-white/80 lg:col-span-5">This gearbox is a live CAD model with 51 components. Turn it, then separate the parts to see how it is built.</p>
        </div>
        <div className="mt-12 lg:mt-20">{viewer}</div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-12">
          <figure data-in className="lg:col-span-5"><div className="lp-frame aspect-[4/3] lg:aspect-auto lg:h-[31vw]"><FilmLoop clip={SHOT.planetary} colour sizes="(min-width: 1024px) 42vw, 100vw" /></div><figcaption className="mt-3 text-[15px] text-white/70">Planetary stage of a rotor gearbox</figcaption></figure>
          <figure data-in className="lg:col-span-3"><div className="lp-frame aspect-[4/3] lg:aspect-auto lg:h-[31vw]"><FilmLoop clip={SHOT.rotor} colour sizes="(min-width: 1024px) 26vw, 100vw" /></div><figcaption className="mt-3 text-[15px] text-white/70">Rotor head and pitch control</figcaption></figure>
          <figure data-in className="sm:col-span-2 lg:col-span-4">
            <Link href="/work/l-bracket" className="lp-frame group flex h-full min-h-[340px] flex-col justify-between !bg-[#eceae6] p-6 text-ink lg:h-[31vw] lg:min-h-0">
              <span className="flex items-start justify-between gap-4 text-[17px] font-medium">Structural study<ArrowUpRight className="size-5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden /></span>
              <Image src="/media/landing/l-bracket-stress.webp" alt="Test bracket coloured by stress, highest at the inside corner" width={900} height={700} sizes="(min-width: 1024px) 30vw, 90vw" className="mx-auto min-h-0 w-auto flex-1 object-contain py-3" />
              {peak && sf ? <span className="grid grid-cols-2 gap-4 border-t border-ink/20 pt-4 text-[14px] text-ink-2"><span><span className="block text-[24px] font-medium leading-tight tracking-[-0.03em] text-ink">{peak.value.toFixed(1)} MPa</span>Peak stress, limit {Math.round(peak.threshold)}</span><span><span className="block text-[24px] font-medium leading-tight tracking-[-0.03em] text-ink">{sf.value.toFixed(2)}</span>Safety factor, minimum {sf.threshold}</span></span> : null}
            </Link>
            <figcaption className="mt-3 text-[15px] text-white/70">Solver result on a demonstration part. Not a safety certification.</figcaption>
          </figure>
        </div>
        <ul className="mt-16 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:mt-24 lg:grid-cols-4">
          {ENGINEERING.map((e) => <li key={e.t} data-in className="border-t border-white/30 pt-5"><h3 className="text-[19px] font-medium tracking-[-0.02em] text-white"><Link href={e.href} className="underline-offset-[6px] hover:underline">{e.t}</Link></h3><p className="mt-3 max-w-[36ch] text-[16px] leading-[1.55] text-white/75">{e.d}</p></li>)}
        </ul>
      </Reveal>
    </section>
  );
}

/* ── Software ────────────────────────────────────────────────────────────────────────────────────────────────── */

const SOFTWARE = [
  { t: "3D in the browser", d: "Assemblies of several hundred parts open without a plug-in, with sectioning and measurement." },
  { t: "Background computing", d: "Simulations are queued, run on separate workers and report their progress." },
  { t: "Accounts and permissions", d: "Clients, engineers and administrators each see only what they are allowed to." },
  { t: "Tested before release", d: "Automated tests cover access rules, project workflows and calculations." },
];

const NOTES = [
  { t: "Assemblies open in the browser", at: "left-[-2%] top-[22%]" },
  { t: "Every part named and numbered", at: "right-[-3%] top-[8%]" },
  { t: "Section, measure, explode", at: "left-[18%] bottom-[9%]" },
];

const STACK = ["TypeScript", "React", "Next.js", "Three.js", "WebGL", "Python", "FastAPI", "PostgreSQL", "Prisma", "Gmsh", "SOLIDWORKS", "Tailwind CSS"];

export function Software() {
  return (
    <section aria-labelledby="lp-soft" className="overflow-hidden bg-[#f5f4f1]">
      <Reveal className="lp-wrap lp-sec !pb-0">
        <Eyebrow n="04">Software</Eyebrow>
        <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end">
          <h2 id="lp-soft" className="lp-h2 lg:col-span-7">Software we designed and built ourselves</h2>
          <div className="lg:col-span-5">
            <p className="lp-lead max-w-[46ch] text-ink-2">These are screens from our own platform, not mock-ups. Clients use it to review models, follow a project and collect files.</p>
            <Link href="/studio" className="lp-btn lp-btn-ink mt-7">Open the live Studio <ArrowUpRight className="size-[18px]" aria-hidden /></Link>
          </div>
        </div>
        <ContainerScroll className="relative mt-12 pb-[12vw] lg:mt-20 lg:pb-[6vw]">
          <div className="relative lg:mx-auto lg:w-[88%]">
            <div className="lp-frame aspect-[16/10] border border-ink/10 shadow-[0_50px_100px_-50px_rgb(15_20_26/0.6)]"><Image src={SCREENS.studio.src} alt={SCREENS.studio.alt} fill sizes="(min-width: 1024px) 82vw, 100vw" className="object-cover object-top" /></div>
            {NOTES.map((n, i) => <span key={n.t} data-in="pop" data-delay={0.25 + i * 0.15} className={cn("soft-note absolute hidden items-center gap-2.5 rounded-full bg-white/90 py-2 pl-2.5 pr-4 text-[14px] font-medium text-ink shadow-[0_18px_40px_-18px_rgb(15_20_26/0.5)] ring-1 ring-ink/10 backdrop-blur md:flex", n.at)}><span className="soft-dot" />{n.t}</span>)}
          </div>
          <div className="lp-frame absolute bottom-0 right-0 aspect-[390/800] w-[30%] border-[3px] border-[#22262b] shadow-[0_40px_80px_-30px_rgb(15_20_26/0.6)] !rounded-[18px] sm:w-[22%] lg:right-[2%] lg:w-[16%] lg:!rounded-[26px] lg:border-[6px]"><Image src={SCREENS.mobile.src} alt={SCREENS.mobile.alt} fill sizes="(min-width: 1024px) 18vw, 30vw" className="object-cover object-top" /></div>
        </ContainerScroll>
        <ul className="mt-14 grid border-t border-ink/15 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4">
          {SOFTWARE.map((e, i) => (
            <Spotlight as="li" tone="light" key={e.t} className={cn("border-b border-ink/15 px-0 py-8 sm:px-6 lg:min-h-[250px] lg:border-b-0 lg:px-8 lg:py-10", i > 0 && "lg:border-l", i % 2 === 1 && "sm:border-l")}>
              <span data-in className="block">
                <span className="font-mono text-[13px] text-mist">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-6 text-[20px] font-medium tracking-[-0.02em]">{e.t}</h3>
                <p className="mt-3 max-w-[36ch] text-[16px] leading-[1.55] text-ink-2">{e.d}</p>
              </span>
            </Spotlight>
          ))}
        </ul>
      </Reveal>
      <div className="border-y border-ink/15 py-6 text-[clamp(1.2rem,1.8vw,1.9rem)] font-medium tracking-[-0.03em] text-ink-2 lg:mt-0">
        <span className="sr-only">Built with: </span><Marquee items={STACK} />
      </div>
      <div className="h-[clamp(60px,6vw,110px)]" />
    </section>
  );
}

/* ── Process ─────────────────────────────────────────────────────────────────────────────────────────────────── */

const STEPS = [
  { t: "Discovery and consultation", d: "We read your brief, ask what is missing and discuss what success looks like.", out: "Agreed problem" },
  { t: "Research and planning", d: "Requirements, limits, schedule and cost are written down. Nothing starts until you approve.", out: "Scope and quotation" },
  { t: "Design and engineering", d: "Concepts become CAD models, interface designs and system architecture.", out: "Reviewed designs" },
  { t: "Development and implementation", d: "Detailed models, drawings and working software, delivered in stages you can see.", out: "Working versions" },
  { t: "Testing and refinement", d: "Analysis, physical tests and software tests are compared with the requirements.", out: "Test evidence" },
  { t: "Delivery and support", d: "You receive the files, code and documents, and help putting them to use.", out: "Released files" },
];

export function Process() {
  return (
    <section aria-labelledby="lp-process" className="bg-white">
      <Reveal className="lp-wrap lp-sec grid gap-x-[6vw] gap-y-12 lg:grid-cols-12">
        <div className="lg:col-span-4"><div className="lg:sticky lg:top-[calc(var(--header-h)+5vh)]">
          <Eyebrow n="08">Process</Eyebrow>
          <h2 id="lp-process" className="lp-h2 mt-6">How we work</h2>
          <p className="lp-lead mt-6 max-w-[34ch] text-ink-2">Six stages. Each one ends with something you can review.</p>
          <Link href="/process" className="lp-btn lp-btn-ink mt-8">The process in detail</Link>
        </div></div>
        <ProgressRail className="lg:col-span-8"><ol>
          {STEPS.map((s, i) => (
            <li key={s.t} data-in className="grid grid-cols-[40px_1fr] gap-x-6 gap-y-3 py-8 md:grid-cols-[40px_1fr_11rem] md:gap-x-10 lg:py-11">
              <span className="hex lp-step relative bg-ink text-white">{String(i + 1).padStart(2, "0")}</span>
              <div><h3 className="lp-h3">{s.t}</h3><p className="mt-3 max-w-[50ch] text-[17px] leading-[1.55] text-ink-2">{s.d}</p></div>
              <p className="col-start-2 text-[15px] md:col-start-3 md:pt-2"><span className="block text-mist">You receive</span>{s.out}</p>
            </li>
          ))}
        </ol></ProgressRail>
      </Reveal>
    </section>
  );
}

/* ── Why us ──────────────────────────────────────────────────────────────────────────────────────────────────── */

const WHY = [
  { t: "Engineering precision", d: "We work to dimensions, tolerances and written limits." },
  { t: "Technical depth", d: "The same team can model a gearbox and write the software that displays it." },
  { t: "Custom solutions", d: "Work is scoped to your problem. You do not pay for a template." },
  { t: "Professional execution", d: "Written scope, staged reviews and clear ownership of every file." },
  { t: "Design and code together", d: "Mechanical, electronic and software decisions are made in one plan." },
  { t: "Quality you can check", d: "Results come with their inputs, tests and limits, so you can verify them." },
];

export function Why() {
  return (
    <section aria-labelledby="lp-why" className="relative isolate overflow-hidden bg-[#e4e3df]">
      <BackgroundCubesGrid className="-z-10 [mask-image:radial-gradient(ellipse_75%_65%_at_70%_18%,#000_25%,transparent_78%)]" />
      <Reveal className="lp-wrap lp-sec">
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7"><Eyebrow n="09">Why us</Eyebrow><h2 id="lp-why" data-in className="lp-h2 mt-6 max-w-[18ch]">Why companies choose one team for both</h2></div>
          <p data-in className="lp-lead max-w-[40ch] text-ink-2 lg:col-span-5">Fewer hand-offs between suppliers means fewer gaps between the part, the drawing and the software.</p>
        </div>
        <ul className="mt-14 grid border-l border-t border-ink/20 sm:grid-cols-2 lg:mt-20 lg:grid-cols-3">
          {WHY.map((w, i) => (
            <Spotlight as="li" tone="light" key={w.t} className="group border-b border-r border-ink/20 bg-[#e4e3df]/85 p-6 backdrop-blur-[3px] sm:p-8 lg:min-h-[300px] lg:p-10">
              <span data-in className="flex h-full flex-col">
                <span className="hex grid size-[42px] place-items-center bg-white/70 font-mono text-[12px] text-ink-2 transition-colors duration-300 group-hover:bg-[var(--cta)] group-hover:text-white">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="lp-h3 mt-10 lg:mt-auto lg:pt-16">{w.t}</h3>
                <p className="mt-3 max-w-[34ch] text-[17px] leading-[1.55] text-ink-2">{w.d}</p>
              </span>
            </Spotlight>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}

/* ── Closing call ────────────────────────────────────────────────────────────────────────────────────────────── */

export function Closing() {
  return (
    <section aria-labelledby="lp-cta" data-header-theme="dark" className="relative isolate flex min-h-[min(92svh,900px)] items-end overflow-hidden bg-[#14171b] text-white">
      <div className="absolute inset-0 -z-10 overflow-hidden"><Settle className="absolute inset-0"><FilmLoop clip={SHOT.chimera} colour sizes="100vw" controlClassName="!bottom-auto right-[var(--x)] top-[calc(var(--header-h)+20px)]" /></Settle><div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgb(15_18_22/0.95)_10%,rgb(15_18_22/0.45)_50%,transparent_80%)]" /></div>
      <Reveal className="lp-wrap grid w-full gap-x-10 gap-y-7 pb-16 pt-[46vh] lg:grid-cols-12 lg:items-end lg:pb-20">
        <div className="lg:col-span-8"><p className="lp-eyebrow text-white/80"><span className="hex-dot" style={{ color: "var(--cta)" }} /><span className="n">10</span>Start a project</p><h2 id="lp-cta" data-in className="lp-h1 mt-6 max-w-[13ch]">Tell us what you want to build</h2></div>
        <div data-in data-delay="0.15" className="lg:col-span-4 lg:pb-2">
          <p className="lp-lead max-w-[38ch] text-white/85">Send a short brief. An engineer reads it and replies with questions or a proposal.</p>
          <div className="mt-7 flex flex-wrap gap-3"><Link href="/commission" className="lp-btn lp-btn-main">Start a project <ArrowRight className="size-[18px]" aria-hidden /></Link><Link href="/contact" className="lp-btn lp-btn-line">Contact us</Link></div>
        </div>
      </Reveal>
    </section>
  );
}
