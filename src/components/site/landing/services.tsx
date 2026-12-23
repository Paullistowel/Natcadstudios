"use client";

/*
 * 03 Services, on graphite. Patterns rebuilt on GSAP and CSS (no library code copied):
 *   "Bento Grid" (Aceternity UI / 21st.dev): one large discipline and two smaller ones in an uneven grid.
 *   "Glowing Effect" (Aceternity UI): a light runs along a tile's border, following the pointer.
 *   "Card Hover Effect" (Aceternity UI): a single highlight slides between the service rows of a tile.
 */

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { SCREENS, still, STILLS } from "@/content/film";
import { gsap, useGSAP, whenMotionOK } from "@/lib/motion";
import { cn } from "@/components/ui/cn";

const S = (slug: string) => `/services/${slug}`;
type Group = { n: string; title: string; text: string; src: string; alt: string; fit: string; items: [string, string][]; wide?: boolean };
const GROUPS: Group[] = [
  {
    n: "01", title: "Software development", wide: true, src: SCREENS.library.src, alt: SCREENS.library.alt, fit: "object-left-top",
    text: "Applications, systems and integrations written for the way your organisation works.",
    items: [["Custom software", S("custom-software-engineering")], ["Web applications", S("web-application-development")], ["Mobile applications", S("mobile-application-development")], ["Enterprise software", S("enterprise-software-solutions")], ["APIs and integrations", S("api-development-integrations")], ["Digital product engineering", S("digital-product-engineering")]],
  },
  {
    n: "02", title: "CAD and engineering", src: still("reel-bevel"), alt: STILLS["reel-bevel"], fit: "object-center",
    text: "Parts, assemblies and drawings that a workshop can make and an engineer can check.",
    items: [["3D CAD modelling", S("cad-modelling-mechanical-design")], ["Product development", S("product-design-development")], ["Assembly modelling", S("assembly-modelling-exploded-views")], ["Engineering drawings", S("technical-drawings-documentation")], ["Structural simulation", S("structural-fea")], ["Reverse engineering", S("reverse-engineering")]],
  },
  {
    n: "03", title: "Digital and technology", src: still("reel-device"), alt: STILLS["reel-device"], fit: "object-center",
    text: "Design, advice and visual communication for technical products and teams.",
    items: [["UI and UX design", S("ui-ux-design")], ["Digital transformation", S("digital-transformation")], ["Technical consulting", S("technical-consulting")], ["Engineering visualisation", S("engineering-visualisation")]],
  },
];

function Tile({ g }: { g: Group }) {
  const hl = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const glow = (e: React.PointerEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - b.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - b.top}px`);
  };
  const slide = (el: HTMLElement | null) => {
    const h = hl.current!;
    if (!el) { h.style.opacity = "0"; return; }
    h.style.opacity = "1";
    h.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop}px)`;
    h.style.width = `${el.offsetWidth}px`;
    h.style.height = `${el.offsetHeight}px`;
  };
  return (
    <article data-tile onPointerMove={glow} className={cn("svc-tile group/tile flex flex-col rounded-[14px] bg-[#16191d] p-5 sm:p-7", g.wide ? "lg:row-span-2 lg:p-9" : "lg:p-8")}>
      <header className="flex items-start justify-between gap-6">
        <div>
          <span className="font-mono text-[13px] text-white/45">{g.n}</span>
          <h3 className={cn("mt-4 font-medium tracking-[-0.04em] text-white", g.wide ? "text-[clamp(2rem,3vw,3.4rem)] leading-[1.02]" : "text-[clamp(1.6rem,2vw,2.3rem)] leading-[1.05]")}>{g.title}</h3>
          <p className="mt-4 max-w-[40ch] text-[16px] leading-[1.55] text-white/65">{g.text}</p>
        </div>
      </header>
      <div data-media className={cn("relative mt-7 overflow-hidden rounded-[8px] bg-[#0d0f12]", g.wide ? "aspect-[16/10]" : "aspect-[16/8]")}>
        <Image src={g.src} alt={g.alt} fill sizes={g.wide ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 36vw, 100vw"} className={cn("object-cover opacity-90 transition-[transform,opacity] duration-[1100ms] ease-[var(--ease-out)] group-hover/tile:scale-[1.04] group-hover/tile:opacity-100", g.fit)} />
      </div>
      <ul ref={list} onPointerLeave={() => slide(null)} className={cn("relative mt-6", g.wide && "lg:mt-auto lg:grid lg:grid-cols-2 lg:gap-x-6 lg:pt-8")}>
        <span ref={hl} aria-hidden className="pointer-events-none absolute left-0 top-0 rounded-[8px] bg-white/[0.07] opacity-0 transition-[transform,width,height,opacity] duration-300 ease-[var(--ease-out)]" />
        {g.items.map(([label, href]) => (
          <li key={href} onPointerEnter={(e) => slide(e.currentTarget)} className="svc-row relative border-t border-white/10">
            <Link href={href} className="group/row relative flex min-h-[50px] items-center justify-between gap-4 px-2 text-[16px] font-medium tracking-[-0.01em] text-white/85 transition-colors duration-200 hover:text-white focus-visible:text-white">
              {label}<ArrowUpRight className="size-4 text-white/40 transition-[transform,color] duration-200 group-hover/row:-translate-y-0.5 group-hover/row:translate-x-0.5 group-hover/row:text-white" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function Services() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => whenMotionOK(() => {
    const q = gsap.utils.selector(root);
    gsap.fromTo(q("[data-head] > *"), { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, stagger: 0.08, ease: "power3.out", scrollTrigger: { trigger: q("[data-head]")[0], start: "top 82%", once: true } });
    q("[data-tile]").forEach((t, i) => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: t, start: "top 85%", once: true } });
      tl.fromTo(t, { y: 60, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 1.1, delay: (i % 2) * 0.12, ease: "power3.out", clearProps: "transform" })
        .fromTo(t.querySelector("[data-media]"), { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.1, ease: "power3.inOut" }, 0.15)
        .fromTo(t.querySelectorAll(".svc-row"), { opacity: 0, x: -14 }, { opacity: 1, x: 0, duration: 0.5, stagger: 0.05, ease: "power2.out" }, 0.5);
      gsap.fromTo(t.querySelector("[data-media] img"), { yPercent: -4, scale: 1.1 }, { yPercent: 4, scale: 1.1, ease: "none", scrollTrigger: { trigger: t, start: "top bottom", end: "bottom top", scrub: true } });
    });
  }), { scope: root });
  return (
    <section ref={root} aria-labelledby="lp-services" data-header-theme="dark" className="relative overflow-hidden bg-[#0c0e10] text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_80%_0%,#1d2228,transparent_70%)]" />
      <div className="lp-wrap lp-sec relative">
        <div data-head className="grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end">
          <p className="lp-eyebrow text-white/75 lg:col-span-12"><span className="hex-dot" style={{ color: "var(--cta)" }} /><span className="n">03</span>Services</p>
          <h2 id="lp-services" className="lp-h2 lg:col-span-7">What we do</h2>
          <div className="lg:col-span-5">
            <p className="lp-lead max-w-[44ch] text-white/70">Three disciplines that usually sit in separate companies. Buy one, or have us run them together.</p>
            <Link href="/services" className="lp-btn lp-btn-line mt-7">All services <ArrowRight className="size-[18px]" aria-hidden /></Link>
          </div>
        </div>
        <div className="mt-14 grid gap-4 lg:mt-20 lg:grid-cols-[1.25fr_1fr] lg:gap-5">
          {GROUPS.map((g) => <Tile key={g.n} g={g} />)}
        </div>
      </div>
    </section>
  );
}
