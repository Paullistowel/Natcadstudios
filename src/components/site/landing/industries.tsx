import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Building2, Network, Sprout } from "lucide-react";
import { still, STILLS } from "@/content/film";
import { model, render } from "@/content/models";
import { cn } from "@/components/ui/cn";
import { Eyebrow } from "./sections";
import { Reveal } from "./reveal";

/*
 * Industries as a honeycomb: the hero's matrix returns, ten cells, one per sector. A cell shows a part of ours that is
 * typical of the sector; sectors where we have no model of our own stay as plain metal cells with a symbol.
 */

export type Cell = { slug: string; name: string; use: string; img?: { src: string; alt: string }; Icon?: typeof Sprout };
const part = (slug: string) => ({ src: render(slug, "dark", 800), alt: `${model(slug).name}, CAD render` });
const pic = (id: Parameters<typeof still>[0]) => ({ src: still(id, 960), alt: STILLS[id] });

export const CELLS: Cell[] = [
  { slug: "aerospace", name: "Aerospace", use: "Airframes, rotors, transmissions", img: pic("chimera-render") },
  { slug: "mechanical-manufacturing", name: "Mechanical", use: "Gearboxes, mechanisms, tooling", img: pic("gearset-low") },
  { slug: "biomedical", name: "Biomedical", use: "Prostheses, medical devices", img: pic("reel-prosthesis") },
  { slug: "agriculture", name: "Agriculture", use: "Implements, mounts, smart farming", Icon: Sprout },
  { slug: "robotics-automation", name: "Robotics", use: "Linkages, actuators, end effectors", img: part("scissor-linkage-assembly") },
  { slug: "energy-power", name: "Energy", use: "Turbines, housings, heat transfer", img: part("lp-turbine-wheel") },
  { slug: "materials", name: "Materials", use: "Selection, stress and thermal checks", img: part("turbofan-fan-blade") },
  { slug: "civil-structural", name: "Civil", use: "Brackets, frames, connections", Icon: Building2 },
  { slug: "automotive-transport", name: "Automotive", use: "Drivetrain parts, enclosures", img: part("tail-gearbox") },
  { slug: "networking-infrastructure", name: "Networking", use: "Racks, enclosures, layouts", Icon: Network },
];

export const ROWS_WIDE = [3, 4, 3];
export const ROWS_NARROW = [2, 3, 2, 3];

export function rows(counts: number[]) {
  let i = 0;
  return counts.map((n) => CELLS.slice(i, (i += n)));
}

// Entrance delay grows with distance from the centre of the comb, so the cells arrive as a ripple.
export const ripple = (row: number, col: number, n: number, rowsN: number) => Math.hypot(col - (n - 1) / 2, (row - (rowsN - 1) / 2) * 0.9) * 0.09;

export function Hex({ c, delay }: { c: Cell; delay: number }) {
  return (
    <li data-in="pop" data-delay={delay.toFixed(2)} className="ind-cell">
      <Link href={`/industries/${c.slug}`} className={cn("hex group relative block size-full overflow-hidden", c.img ? "bg-[#0d1013]" : "hx-metal")}>
        {c.img ? <Image src={c.img.src} alt="" fill sizes="(min-width: 1024px) 15vw, 32vw" className="object-cover opacity-75 transition-[transform,opacity] duration-700 ease-[var(--ease-out)] group-hover:scale-110 group-hover:opacity-100 group-focus-visible:opacity-100" /> : null}
        <span aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_50%_70%,rgb(8_10_12/0.85),rgb(8_10_12/0.15)_70%)] transition-opacity duration-500 group-hover:opacity-70" />
        <span className="absolute inset-x-[14%] bottom-[24%] top-[30%] flex flex-col items-center justify-end text-center">
          {c.Icon ? <c.Icon className="mb-auto size-[clamp(22px,2vw,34px)] text-white/70" strokeWidth={1.25} aria-hidden /> : null}
          <span className="text-[clamp(15px,1.25vw,21px)] font-medium tracking-[-0.02em] text-white">{c.name}</span>
          <span className="mt-1 hidden text-[13px] leading-snug text-white/70 transition-opacity duration-300 sm:block lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-visible:opacity-100">{c.use}</span>
        </span>
        <ArrowUpRight className="absolute left-1/2 top-[14%] size-4 -translate-x-1/2 text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden />
      </Link>
    </li>
  );
}

export function Industries() {
  return (
    <section aria-labelledby="lp-ind" data-header-theme="dark" className="relative overflow-hidden bg-[#0b0d0f] text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_70%_50%,#1c2126,transparent_70%)]" />
      <Reveal className="lp-wrap lp-sec relative grid gap-x-[5vw] gap-y-14 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-4">
          <Eyebrow n="06" dark>Industries</Eyebrow>
          <h2 id="lp-ind" data-in className="lp-h2 mt-6">Ten sectors, one method</h2>
          <p data-in className="lp-lead mt-6 max-w-[38ch] text-white/75">Loads, materials and standards change from one industry to the next. Our way of modelling, checking and documenting does not.</p>
          <Link data-in href="/industries" className="lp-btn lp-btn-line mt-8">All industries <ArrowUpRight className="size-[18px]" aria-hidden /></Link>
        </div>
        <div className="lg:col-span-8">
          <nav aria-label="Industries" className="ind-comb hidden lg:block">{rows(ROWS_WIDE).map((r, i) => <ul key={i} className="ind-row">{r.map((c, j) => <Hex key={c.slug} c={c} delay={ripple(i, j, r.length, ROWS_WIDE.length)} />)}</ul>)}</nav>
          <nav aria-label="Industries" className="ind-comb lg:hidden">{rows(ROWS_NARROW).map((r, i) => <ul key={i} className="ind-row">{r.map((c) => <Hex key={c.slug} c={c} delay={0} />)}</ul>)}</nav>
          <p className="mt-8 text-[14px] text-white/55 lg:text-right">Cells show parts from our own models that are typical of each sector.</p>
        </div>
      </Reveal>
    </section>
  );
}
