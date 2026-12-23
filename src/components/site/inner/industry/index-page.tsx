import "@/components/site/landing/landing.css";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { CELLS, Hex, ripple, rows, ROWS_NARROW, ROWS_WIDE } from "@/components/site/landing/industries";
import { Reveal } from "@/components/site/landing/reveal";
import { IndustryHeroMotion } from "./motion";

/*
 * Industries index: the landing page's honeycomb at full size as the opening, then an editorial index of the ten
 * sectors. Hovering a row brings in that sector's cell.
 */

const COMB = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="69.28" height="120"><path d="M34.64 0L69.28 20L69.28 60L34.64 80L0 60L0 20ZM34.64 80L34.64 120" fill="none" stroke="#c8d6e2" stroke-opacity="0.08" stroke-width="1"/></svg>')}")`;

export type IndexRow = { slug: string; name: string; summary: string; analyses: number; projects: number };

export function IndustriesIndex({ list }: { list: IndexRow[] }) {
  const cell = (slug: string) => CELLS.find((c) => c.slug === slug);
  return (
    <div className="lp">
      <section aria-labelledby="ind-h1" data-header-theme="dark" className="bleed relative overflow-hidden bg-[#081015] text-white">
        <IndustryHeroMotion className="relative">
          <div aria-hidden data-comb className="pointer-events-none absolute -inset-y-[20%] inset-x-0 [mask-image:radial-gradient(ellipse_70%_70%_at_68%_50%,#000_25%,transparent_80%)]" style={{ backgroundImage: COMB }} />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_45%_60%_at_70%_50%,#17222b,transparent_75%)]" />
          <div className="lp-wrap relative grid min-h-[100svh] items-center gap-x-10 gap-y-14 pb-[calc(var(--bar)+48px)] pt-[calc(var(--header-h)+72px)] lg:grid-cols-12 lg:pb-16 lg:pt-[calc(var(--header-h)+24px)]">
            <div className="lg:col-span-4">
              <p data-up className="lp-eyebrow text-white/75"><span className="hex-dot" style={{ color: "var(--cta)" }} /><span className="n">{String(list.length).padStart(2, "0")}</span>Sectors</p>
              <h1 id="ind-h1" className="mt-6 text-[clamp(3rem,6vw,7rem)] font-medium leading-[0.95] tracking-[-0.055em]">
                <span data-line className="block overflow-hidden pb-[0.06em]"><span className="block">Industries</span></span>
                <span data-line className="block overflow-hidden pb-[0.06em]"><span className="block text-white/55">we serve</span></span>
              </h1>
              <p data-up className="mt-7 max-w-[38ch] text-[clamp(1.05rem,1.25vw,1.3rem)] leading-[1.5] text-white/80">Loads, materials and standards change from one industry to the next. Our way of modelling, checking and documenting does not.</p>
              <div data-up className="mt-9 flex flex-wrap gap-3">
                <Link href="/commission" className="lp-btn lp-btn-main">Submit a brief <ArrowRight className="size-[18px]" aria-hidden /></Link>
                <a href="#ind-index" className="lp-btn lp-btn-line">Sector index</a>
              </div>
            </div>
            <Reveal className="lg:col-span-8">
              <nav aria-label="Industries" className="ind-comb ind-comb-lg hidden lg:block">{rows(ROWS_WIDE).map((r, i) => <ul key={i} className="ind-row">{r.map((c, j) => <Hex key={c.slug} c={c} delay={0.3 + ripple(i, j, r.length, ROWS_WIDE.length)} />)}</ul>)}</nav>
              <nav aria-label="Industries" className="ind-comb lg:hidden">{rows(ROWS_NARROW).map((r, i) => <ul key={i} className="ind-row">{r.map((c) => <Hex key={c.slug} c={c} delay={0} />)}</ul>)}</nav>
            </Reveal>
          </div>
        </IndustryHeroMotion>
      </section>

      <section id="ind-index" aria-labelledby="ind-index-h" className="bleed scroll-mt-[var(--header-h)] bg-white">
        <Reveal className="lp-wrap lp-sec">
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7"><p data-in className="lp-eyebrow text-ink-2"><span className="hex-dot" style={{ color: "var(--cta)" }} /><span className="n">01</span>Index</p><h2 id="ind-index-h" data-in className="lp-h2 mt-6">Every sector, one method</h2></div>
            <p data-in className="lp-lead max-w-[42ch] text-ink-2 lg:col-span-5">Each page lists the work we take on, the analysis available and how it is delivered.</p>
          </div>
          <ol className="mt-14 lg:mt-20">
            {list.map((r, i) => {
              const c = cell(r.slug);
              return (
                <li key={r.slug} data-in className="border-t border-ink/15 last:border-b">
                  <Link href={`/industries/${r.slug}`} className="ind-line group grid grid-cols-[2.5rem_1fr_auto] items-center gap-x-4 py-6 lg:grid-cols-[4rem_minmax(0,1.1fr)_minmax(0,1fr)_7rem_auto] lg:gap-x-8 lg:py-8">
                    <span className="font-mono text-[13px] text-mist">{String(i + 1).padStart(2, "0")}</span>
                    <span className="text-[clamp(1.4rem,2.6vw,2.9rem)] font-medium leading-[1.04] tracking-[-0.04em] text-ink transition-[color,transform] duration-500 ease-[var(--ease-out)] group-hover:translate-x-2 group-hover:text-[var(--cta)]">{r.name}</span>
                    <span className="col-span-3 col-start-2 mt-2 max-w-[52ch] text-[16px] leading-[1.5] text-ink-2 lg:col-span-1 lg:col-start-auto lg:mt-0">{r.summary}</span>
                    <span className="hidden text-[14px] leading-[1.4] text-mist lg:block">{r.analyses} analyses{r.projects ? <><br />{r.projects} project{r.projects > 1 ? "s" : ""}</> : null}</span>
                    <span className="relative col-start-3 row-start-1 grid size-12 place-items-center lg:col-start-auto lg:row-start-auto lg:size-[88px]">
                      <span aria-hidden className={cn("ind-thumb absolute inset-0 hidden overflow-hidden lg:block", c?.img ? "bg-[#0d1013]" : "hx-metal")}>{c?.img && <Image src={c.img.src} alt="" fill sizes="88px" className="object-cover" />}</span>
                      <ArrowUpRight className="relative size-5 text-ink transition-[color,transform] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 lg:text-white" aria-hidden />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </Reveal>
      </section>
    </div>
  );
}
