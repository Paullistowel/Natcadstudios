"use client";

/*
 * 02 Company. Patterns rebuilt on GSAP (no library code copied):
 *   "Text Reveal" (Magic UI, listed on 21st.dev): the statement lights up word by word as it is read.
 *   "Parallax Scroll" (Aceternity UI): two columns of images travel at different speeds past each other.
 *   "Tracing Beam" (Aceternity UI), simplified: each point's rule draws in as it arrives.
 */

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { ArrowUpRight } from "lucide-react";
import { model, render } from "@/content/models";
import { SITE } from "@/content/site";
import { gsap, useGSAP, whenMotionOK } from "@/lib/motion";

const STATEMENT = `${SITE.name} is a 3D modelling, CAD and simulation studio for companies that build physical products. We design the part, model it in detail, and test it in simulation before it is made.`;

const VALUE = [
  { t: "The problem", d: "New products need a design, an analysis and a set of drawings. Split between suppliers, each one is late for a different reason." },
  { t: "What we do", d: "We take the whole brief: mechanical design, 3D models, simulation and drawings, under one plan and one point of contact." },
  { t: "What you get", d: "CAD files you own, drawings you can build from, and a record of how each decision was reached." },
];

// Close crops of parts from our own models, all rendered on the same dark ground.
const COL_A = ["main-gearbox", "turbofan-fan-module", "input-bevel-gear-shaft", "lp-turbine-wheel"];
const COL_B = ["hp-compressor-rotor", "planetary-ring-gear", "tail-gearbox", "hp-turbine-disk"];

export function Company() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => whenMotionOK(() => {
    const q = gsap.utils.selector(root);
    gsap.fromTo(q("[data-word]"), { opacity: 0.13 }, { opacity: 1, ease: "none", stagger: 0.08, scrollTrigger: { trigger: q("[data-statement]")[0], start: "top 78%", end: "bottom 42%", scrub: 0.6 } });
    gsap.fromTo(q("[data-col-a]"), { yPercent: 6 }, { yPercent: -16, ease: "none", scrollTrigger: { trigger: q("[data-field]")[0], start: "top bottom", end: "bottom top", scrub: true } });
    gsap.fromTo(q("[data-col-b]"), { yPercent: -18 }, { yPercent: 4, ease: "none", scrollTrigger: { trigger: q("[data-field]")[0], start: "top bottom", end: "bottom top", scrub: true } });
    q("[data-point]").forEach((el) => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top 82%", once: true } });
      tl.fromTo(el.querySelector("[data-rule]"), { scaleX: 0 }, { scaleX: 1, duration: 1.1, ease: "power3.inOut" })
        .fromTo(el.querySelectorAll("[data-rise]"), { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, stagger: 0.08, ease: "power3.out" }, 0.25);
    });
  }), { scope: root });

  const words = STATEMENT.split(" ");
  return (
    <section ref={root} aria-labelledby="lp-company" className="bg-white">
      <div className="lp-wrap lp-sec">
        <p className="lp-eyebrow text-ink-2"><span className="hex-dot" style={{ color: "var(--cta)" }} /><span className="n">02</span>Company</p>
        <h2 id="lp-company" data-statement className="mt-8 max-w-[30ch] text-[clamp(2rem,3.9vw,4.6rem)] font-medium leading-[1.06] tracking-[-0.042em] text-ink">
          {words.map((w, i) => <span key={i} data-word className="inline">{w}{i < words.length - 1 ? " " : ""}</span>)}
        </h2>

        <div className="mt-20 grid gap-x-[5vw] gap-y-16 lg:mt-32 lg:grid-cols-12">
          <div className="lg:col-span-5 lg:pt-[8vh]">
            <ol className="space-y-14 lg:space-y-24">
              {VALUE.map((v, i) => (
                <li key={v.t} data-point>
                  <div className="relative h-px bg-ink/10"><div data-rule className="absolute inset-0 origin-left bg-ink" /></div>
                  <div className="mt-6 grid grid-cols-[3rem_1fr] gap-x-4">
                    <span data-rise className="font-mono text-[13px] text-mist">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <h3 data-rise className="lp-h3">{v.t}</h3>
                      <p data-rise className="mt-4 max-w-[40ch] text-[17px] leading-[1.6] text-ink-2">{v.d}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            <Link href="/about" className="lp-btn lp-btn-ink mt-14 lg:mt-20">About the studio <ArrowUpRight className="size-[18px]" aria-hidden /></Link>
          </div>

          <div data-field className="relative h-[78svh] min-h-[520px] overflow-hidden rounded-[var(--round)] bg-[#091117] lg:col-span-7 lg:h-[118svh]">
            <div className="absolute inset-0 grid grid-cols-2 gap-3 p-3 sm:gap-4 sm:p-4">
              {[COL_A, COL_B].map((col, c) => (
                <div key={c} {...(c === 0 ? { "data-col-a": "" } : { "data-col-b": "" })} className="flex flex-col gap-3 will-change-transform sm:gap-4">
                  {[...col, ...col.slice(0, 1)].map((slug, i) => (
                    <figure key={i} className="group relative aspect-[4/5] shrink-0 overflow-hidden rounded-[6px] bg-[#0c151b] ring-1 ring-inset ring-white/[0.06]">
                      <Image src={render(slug, "macro", 800)} alt={i < col.length ? `${model(slug).name}, CAD render` : ""} fill sizes="(min-width: 1024px) 28vw, 48vw" className="object-cover transition-transform duration-[1400ms] ease-[var(--ease-out)] group-hover:scale-[1.07]" />
                      <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#091117]/90 to-transparent px-4 pb-3.5 pt-10 text-[13px] text-white/80"><span>{model(slug).name}</span><span className="font-mono text-[11px] text-white/45">{String(c * 4 + (i % col.length) + 1).padStart(2, "0")}</span></figcaption>
                    </figure>
                  ))}
                </div>
              ))}
            </div>
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#091117] to-transparent" />
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#091117] to-transparent" />
            <p className="absolute left-5 top-5 flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[13px] text-white/85 ring-1 ring-inset ring-white/15 backdrop-blur"><span className="hex-dot !h-[9px] !w-2" style={{ color: "var(--cta)" }} />Parts from our own models</p>
          </div>
        </div>
      </div>
    </section>
  );
}
