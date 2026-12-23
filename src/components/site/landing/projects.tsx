"use client";

/*
 * 06 Selected projects. Patterns rebuilt on GSAP and CSS (no library code copied):
 *   Horizontal scroll gallery (21st.dev): on desktop the section holds while the projects travel past, with a progress
 *   bar and counter; on phones and with reduced motion it is an ordinary swipe row.
 *   "Focus Cards" (Aceternity UI): hovering one project dims the others.
 *   Inner parallax: each picture drifts inside its frame as the row moves.
 */

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { SCREENS, SHOT, type FilmClip } from "@/content/film";
import { gsap, useGSAP, whenMotionOK } from "@/lib/motion";
import { cn } from "@/components/ui/cn";
import { ClipPreview } from "./clip-card";

type Project = { slug: string; title: string; kind: string; text: string; tags: string; media: FilmClip | { src: string; alt: string }; wide?: boolean };
const PROJECTS: Project[] = [
  { slug: "chimera-helicopter", title: "Chimera", kind: "Aerospace", text: "A compound helicopter modelled complete, from airframe to gear teeth.", tags: "Mechanical design · Assembly modelling · Film", media: SHOT.chimera, wide: true },
  { slug: "prosthetic-leg", title: "Prosthetic leg", kind: "Medical devices", text: "A below-knee prosthesis with a carbon foot and a sprung ankle.", tags: "Product development · CAD modelling", media: SHOT.prosthesis },
  { slug: "handheld-device", title: "Handheld device", kind: "Electronics", text: "Case, sensor tip and circuit board developed as one model.", tags: "Product development · Mechatronics", media: SHOT.device },
  { slug: "natcad-platform", title: "Natcad platform", kind: "Software", text: "Our web platform for 3D review, simulation and client delivery.", tags: "Software engineering · UI/UX design", media: SCREENS.results, wide: true },
  { slug: "turbofan-propulsion-pod", title: "Turbofan pod", kind: "Propulsion", text: "An engine, nacelle and mount, shown through a transparent case.", tags: "Mechanical design · Visualisation", media: SHOT.pod },
  { slug: "bicycle", title: "Bicycle", kind: "Consumer products", text: "A complete bicycle, down to the chain links and spokes.", tags: "Product development · CAD modelling", media: SHOT.bicycle },
  { slug: "harp", title: "HARP", kind: "Medical devices", text: "A hand-worn device with five tubes running to finger caps.", tags: "Mechanical design · Product development", media: SHOT.harp },
];
const N = PROJECTS.length;

export function Projects() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => whenMotionOK(() => {
    const q = gsap.utils.selector(root);
    gsap.fromTo(q("[data-head] > *"), { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, stagger: 0.08, ease: "power3.out", scrollTrigger: { trigger: q("[data-head]")[0], start: "top 85%", once: true } });
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px)", () => {
      const track = q("[data-track]")[0] as HTMLElement;
      const bar = q("[data-bar]")[0];
      const count = q("[data-count]")[0];
      const dist = () => track.scrollWidth - track.clientWidth;
      const move = gsap.to(track.firstElementChild, {
        x: () => -dist(), ease: "none",
        scrollTrigger: {
          trigger: q("[data-stage]")[0], start: "top top", end: () => `+=${dist()}`, pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1,
          onUpdate: (st) => {
            track.firstElementChild!.removeAttribute("data-focus"); gsap.set(bar, { scaleX: st.progress }); count.textContent = String(Math.min(N, Math.round(st.progress * (N - 1)) + 1)).padStart(2, "0"); },
        },
      });
      q("[data-par]").forEach((el) => gsap.fromTo(el, { xPercent: -6 }, { xPercent: 6, ease: "none", scrollTrigger: { trigger: el.parentElement, containerAnimation: move, start: "left right", end: "right left", scrub: true } }));
      q("[data-card]").forEach((el) => gsap.fromTo(el.querySelector("[data-meta]"), { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: "power3.out", scrollTrigger: { trigger: el, containerAnimation: move, start: "left 88%", once: true } }));
    });
    return () => mm.revert();
  }), { scope: root });

  return (
    <section ref={root} aria-labelledby="lp-work" className="bg-white">
      <div data-stage className="lg:flex lg:h-[100svh] lg:flex-col lg:justify-center lg:pt-[var(--header-h)]">
        <div data-head className="lp-wrap grid gap-x-10 gap-y-6 pt-[clamp(76px,9vw,150px)] lg:grid-cols-12 lg:items-end lg:pt-0">
          <p className="lp-eyebrow text-ink-2 lg:col-span-12"><span className="hex-dot" style={{ color: "var(--cta)" }} /><span className="n">06</span>Work</p>
          <h2 id="lp-work" className="lp-h2 lg:col-span-6">Selected projects</h2>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-5 lg:col-span-6 lg:justify-end">
            <div className="hidden items-center gap-4 lg:flex" aria-hidden>
              <span className="font-mono text-[13px] text-ink"><span data-count>01</span><span className="text-mist"> / {String(N).padStart(2, "0")}</span></span>
              <span className="relative h-px w-40 bg-ink/15"><span data-bar className="absolute inset-0 origin-left scale-x-0 bg-[var(--cta)]" /></span>
            </div>
            <Link href="/work" className="lp-btn lp-btn-ink">All projects <ArrowRight className="size-[18px]" aria-hidden /></Link>
          </div>
        </div>

        <div data-track className="mt-10 overflow-x-auto overscroll-x-contain [scrollbar-width:none] snap-x snap-mandatory lg:mt-14 lg:snap-none lg:overflow-hidden [&::-webkit-scrollbar]:hidden">
          <ul onPointerMove={(e) => e.currentTarget.setAttribute("data-focus", "")} onPointerLeave={(e) => e.currentTarget.removeAttribute("data-focus")} className="proj-row flex w-max gap-4 px-[var(--x)] pb-4 will-change-transform lg:gap-6 lg:pb-0">
            {PROJECTS.map((p, i) => (
              <li key={p.slug} data-card className={cn("proj-card snap-start", p.wide ? "w-[86vw] sm:w-[66vw] lg:w-[50vw]" : "w-[78vw] sm:w-[48vw] lg:w-[31vw]")}>
                <Link href={`/work/${p.slug}`} className="group block">
                  <span className="lp-frame block h-[52svh] max-h-[560px] min-h-[300px] lg:h-[54svh]">
                    <span data-par className="absolute -inset-x-[7%] inset-y-0 block">
                      {"seconds" in p.media ? <ClipPreview clip={p.media} sizes={p.wide ? "(min-width: 1024px) 56vw, 90vw" : "(min-width: 1024px) 36vw, 80vw"} /> : <Image src={p.media.src} alt={p.media.alt} fill sizes="(min-width: 1024px) 56vw, 90vw" className="object-cover object-[62%_50%] transition-transform duration-[900ms] ease-[var(--ease-out)] group-hover:scale-[1.025]" />}
                    </span>
                    <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-[13px] font-medium text-ink backdrop-blur">{p.kind}</span>
                    <span className="absolute bottom-4 right-4 grid size-11 place-items-center rounded-full bg-white text-ink opacity-0 transition-[opacity,transform] duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 lg:translate-y-2 lg:group-hover:translate-y-0"><ArrowUpRight className="size-5" aria-hidden /></span>
                  </span>
                  <span data-meta className="mt-5 grid grid-cols-[2.5rem_1fr] gap-x-3">
                    <span className="pt-1.5 font-mono text-[13px] text-mist">{String(i + 1).padStart(2, "0")}</span>
                    <span>
                      <span className="lp-h3 block">{p.title}</span>
                      <span className="mt-2 block max-w-[44ch] text-[16px] leading-[1.5] text-ink-2">{p.text}</span>
                      <span className="mt-2 block text-[14px] text-mist">{p.tags}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="lp-wrap pb-[clamp(76px,9vw,150px)] pt-12 text-[15px] leading-[1.55] text-mist lg:pt-16">These are our own designs, published to show how we work. Client projects stay private unless the client agrees to publish them.</p>
    </section>
  );
}
