import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SITE } from "@/content/site";
import { HexMatrix } from "./hex-matrix";

/** Hero: the hexagonal matrix with the showreel at its centre, and the company's position on the left. */
export function Hero() {
  return (
    <section aria-labelledby="lp-h1" data-header-theme="dark" className="bleed relative bg-[#081015] text-white lg:h-[100svh] lg:min-h-[700px]">
      <HexMatrix className="h-[66svh] min-h-[430px] lg:absolute lg:inset-0 lg:h-auto" />
      <div className="relative px-5 pb-[calc(var(--bar)+28px)] pt-8 sm:px-8 lg:pointer-events-none lg:absolute lg:inset-y-0 lg:left-[var(--rail)] lg:flex lg:w-[45%] lg:flex-col lg:justify-center lg:px-[clamp(24px,2.6vw,48px)] lg:pb-0 lg:pt-[var(--header-h)]">
        <div className="lg:pointer-events-auto">
          <p className="hx-in flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px] uppercase tracking-[0.12em] text-white/80 sm:text-[13px] sm:tracking-[0.14em]">
            <span className="hex-dot text-[var(--cta)]" /><span className="whitespace-nowrap">CAD engineering</span><span className="text-white/35">/</span><span className="whitespace-nowrap">3D modelling</span><span className="text-white/35">/</span><span>Software</span>
          </p>
          <h1 id="lp-h1" className="mt-7 text-[clamp(2.7rem,4.15vw,5.6rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-white">
            <span className="hx-line block lg:whitespace-nowrap"><span>Precision engineering.</span></span>
            <span className="hx-line block lg:whitespace-nowrap"><span className="hero-steel">Intelligent software.</span></span>
          </h1>
          <span aria-hidden className="hx-in mt-8 block h-px w-16 bg-[var(--cta)]" style={{ animationDelay: "420ms" }} />
          <p className="hx-in mt-8 max-w-[44ch] text-[clamp(1.1rem,1.3vw,1.4rem)] leading-[1.55] text-white/90" style={{ animationDelay: "500ms" }}>
            {SITE.name} designs mechanical products, models them in 3D and builds the software around them, with one team from first sketch to working system.
          </p>
          <div className="hx-in mt-10 flex flex-wrap gap-3" style={{ animationDelay: "650ms" }}>
            <Link href="/commission" className="lp-btn lp-btn-main">Start a project <ArrowRight className="size-[18px]" aria-hidden /></Link>
            <Link href="/work" className="lp-btn lp-btn-line">Explore our work</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
