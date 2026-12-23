import { FilmScroll } from "@/components/brand/film-scroll";
import { Still } from "@/components/brand/film-loop";
import { Glass } from "@/components/brand/glass";
import { Action } from "@/components/site/primitives";
import { Context } from "@/components/site/context";
import { WORKFLOW } from "@/components/site/workflow";
import { Beat, Hero } from "@/components/site/inner/scene";

export const metadata = {
  title: "Engineering process",
  description: "From client brief to delivery: what happens at each stage of a Natcadstudios project and what you receive.",
};

const FILM = "bleed theme-night [--glass-fill:rgb(10_18_26/0.72)] [&>div:first-child]:-ml-[var(--rail)]";

function Stage({ i }: { i: number }) {
  const w = WORKFLOW[i];
  return (
    <Beat at={(["bl", "cr", "cl", "br"] as const)[i % 4]} id={w.key} aria-labelledby={`${w.key}-t`} className="!min-h-[92svh] scroll-mt-0">
      <Glass className="w-full max-w-[440px] p-6 lg:p-7">
        <p className="font-mono text-[13px]">{i + 1} / {WORKFLOW.length}</p>
        <h2 id={`${w.key}-t`} className="mt-2 text-[clamp(2rem,3.4vw,3.6rem)] font-medium leading-[0.94] tracking-[-0.055em]">{w.title}</h2>
        <p className="mt-3 text-[16px] leading-[1.4]">{w.short}</p>
        <details className="group/d mt-5 border-t border-current/20">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[15px] font-medium [&::-webkit-details-marker]:hidden">You receive<span aria-hidden className="text-[22px] font-normal leading-none transition-transform duration-300 group-open/d:rotate-45">+</span></summary>
          <ul className="space-y-1.5 pb-3 text-[14px] leading-[1.45]">{w.receive.map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="border-t border-current/20 pt-3 text-[14px] leading-[1.5]">{w.detail}</p>
        </details>
      </Glass>
    </Beat>
  );
}

/** Nine stages over one aircraft: a drawing becomes the assembled machine, and the machine leaves the hangar. */
export default function ProcessPage() {
  return (
    <>
    <div data-header-theme="dark">
      <FilmScroll sequence={["outline", "assemble"]} priority className={FILM}>
        {/* The film opens on black, so the finished line drawing holds the first screen and scrolls away. */}
        <div aria-hidden className="absolute inset-y-0 left-0 right-0 -ml-[var(--rail)] h-[100svh] overflow-hidden"><Still id="outline-front" priority /></div>
        <Hero layout="base" className="relative">
          <h1 className="text-[clamp(4.4rem,16vw,19rem)] font-medium leading-[0.78] tracking-[-0.075em] text-white">Process</h1>
          <nav aria-label="Stages" className="w-full max-w-[340px]">
            <Glass className="p-3 lg:p-4"><ol className="max-lg:columns-2 max-lg:gap-3">{WORKFLOW.map((w, i) => <li key={w.key}><a href={`#${w.key}`} className="flex min-h-11 items-center gap-3 rounded-full px-3 text-[14px] leading-tight underline-offset-4 hover:underline lg:min-h-9 lg:text-[15px]"><span className="w-3 font-mono text-[12px]">{i + 1}</span>{w.title}</a></li>)}</ol></Glass>
          </nav>
        </Hero>
        {[0, 1, 2, 3, 4].map((i) => <Stage key={i} i={i} />)}
      </FilmScroll>
      <FilmScroll sequence={["rollout"]} className={FILM}>
        {[5, 6, 7, 8].map((i) => <Stage key={i} i={i} />)}
        <Beat at="bl"><Glass className="w-full max-w-[440px] p-6 lg:p-7"><p className="text-[clamp(1.8rem,2.9vw,3rem)] font-medium leading-[0.96] tracking-[-0.05em]">Start with a brief</p><p className="mt-3 text-[15px] leading-[1.45]">Around ten minutes. An engineer reviews every one.</p><div className="mt-6"><Action href="/commission">Submit a brief</Action></div></Glass></Beat>
      </FilmScroll>
    </div>
      <Context
        title="Common questions"
        points={[
          { title: "What can I send?", text: "Up to eight files of 50 MB each: CAD models, drawings, photographs, PDFs or a zip archive." },
          { title: "How is work priced?", text: "By quotation, once an engineer has reviewed your brief. Nothing starts until you accept it." },
          { title: "Who sees my files?", text: "Only the people working on your project. Files are private and every download is recorded." },
          { title: "Do you certify designs?", text: "No. We provide models, analysis and evidence. Certification stays with the responsible authority." },
        ]}
        action={<Action href="/commission">Submit a brief</Action>}
      />
    </>
  );
}
