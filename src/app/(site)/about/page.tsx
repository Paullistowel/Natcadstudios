import { Still } from "@/components/brand/film-loop";
import { Glass } from "@/components/brand/glass";
import { Context } from "@/components/site/context";
import { Action } from "@/components/site/primitives";
import { Beat, Hero, Scene } from "@/components/site/inner/scene";

export const metadata = { title: "About", description: "What Natcadstudios does and the principles behind how we work." };

const PRINCIPLES = [
  { t: "Evidence over assertion", d: "A result is reported only when it comes from a recorded solver run, a measured test or a documented engineering review, and the report states which." },
  { t: "Automation stated plainly", d: "Our platform executes a defined set of tasks. All other work is delivered by engineers using external tools, and every service is labelled accordingly." },
  { t: "Traceable by default", d: "Requirements, model revisions, solver inputs and test records are linked, so any conclusion can be traced back and repeated." },
  { t: "Simulation is not certification", d: "Analysis supports engineering judgement. It does not on its own prove safety, regulatory compliance or fitness for purpose." },
  { t: "Client data stays private", d: "Client models and files are private by default and shared only with the people working on the project." },
];

/** The hangar doors in the film stand slightly open. Scrolling opens them until the page is daylight. */
export default function AboutPage() {
  return (
    <>
      <Scene rest={0} className="[--glass-fill:rgb(10_18_26/0.7)]" backdrop={
        <>
          {/* The gap sits at 50.5% of the still, so the picture scales about that line and the light widens from it. */}
          <div className="absolute left-1/2 top-0 aspect-[16/9] h-full min-w-full -translate-x-1/2"><div className="absolute inset-0 origin-[50.5%_50%]" style={{ transform: "scale(calc(1 + var(--p) * 0.9))" }}><Still id="hangar-tail" priority /></div></div>
          <div className="absolute inset-0 bg-[#eef1f4]" style={{ clipPath: "inset(0 calc(50% - clamp(0%, (var(--p) - 0.42) * 100%, 50%)) 0 calc(50% - clamp(0%, (var(--p) - 0.42) * 100%, 50%)))", opacity: "clamp(0, calc((var(--p) - 0.4) * 30), 1)" }} />
        </>
      }>
        <Hero><h1 className="max-w-[9ch] text-[clamp(3.2rem,9vw,10.5rem)] font-medium leading-[0.84] tracking-[-0.065em] text-white">Engineering you can trace</h1></Hero>
        <Beat at="bl"><Glass className="max-w-[460px] p-6 lg:p-7"><p className="text-[19px] font-medium leading-[1.32] tracking-[-0.02em]">Natcadstudios is a CAD and 3D modelling studio. We design, simulate and document mechanical products.</p></Glass></Beat>
        <Beat at="cl" className="!min-h-[110svh]"><div><p className="max-w-[16ch] text-[clamp(2.4rem,5.6vw,6.2rem)] font-medium leading-[0.92] tracking-[-0.058em] text-ink">Every project keeps its evidence in one place.</p><p className="mt-8 max-w-[52ch] text-[clamp(1.1rem,1.35vw,1.4rem)] leading-[1.45] text-ink-2">Models, requirements, results and reports sit together in a private workspace, so you can see how each decision was reached.</p></div></Beat>
      </Scene>
      <Context
        title="What we bring"
        points={[
          { title: "Design in CAD", text: "We model parts and assemblies in SOLIDWORKS, from single components to a complete helicopter." },
          { title: "Our own platform", text: "Clients review models in the browser, follow progress and download released files." },
          { title: "Built-in analysis", text: "Structural, thermal and vibration studies run on our solver, which we check against textbook solutions." },
          { title: "Clear documents", text: "Drawings, reports and visuals that a workshop, a buyer or a reviewer can use." },
        ]}
        className="!bg-pearl"
      />
      <section className="relative grid gap-x-8 gap-y-12 bg-paper px-5 py-16 sm:px-8 lg:grid-cols-12 lg:px-10 lg:py-28">
        <div className="lg:col-span-4"><h2 className="text-[clamp(2.4rem,5.2vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.055em] text-ink">Principles</h2><div className="mt-10"><Action href="/commission">Submit a brief</Action></div></div>
        <div className="lg:col-span-7 lg:col-start-6">{PRINCIPLES.map((p) => <div key={p.t} className="grid gap-x-8 gap-y-2 border-t border-ink/20 py-6 sm:grid-cols-[15rem_1fr]"><h3 className="text-[20px] font-medium leading-[1.2] tracking-[-0.03em] text-ink">{p.t}</h3><p className="max-w-[56ch] text-[16px] leading-[1.55] text-ink-2">{p.d}</p></div>)}</div>
      </section>
    </>
  );
}
