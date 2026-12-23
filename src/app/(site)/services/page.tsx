import Link from "next/link";
import { db } from "@/lib/db";
import { Glass } from "@/components/brand/glass";
import { Still } from "@/components/brand/film-loop";
import { AVAILABILITY, Action, availabilityOf } from "@/components/site/primitives";
import { Part } from "@/components/site/inner/part";
import { Plates } from "@/components/site/inner/plates";
import { Beat, Hero, Scene } from "@/components/site/inner/scene";
import { Context } from "@/components/site/context";
import { safe } from "@/components/site/data";
import { cn } from "@/components/ui/cn";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Services",
  description: "Engineering design, analysis, validation and documentation services, each marked as run on the platform, engineer-delivered or planned.",
};

const big = (slug: string, cls = "") => <div className="absolute inset-0 grid place-items-center max-lg:pb-[46svh] lg:left-[34%]"><Part slug={slug} priority={slug === "main-gearbox"} eager className={cn("max-h-[42svh] w-auto max-w-[92%] object-contain lg:max-h-[78svh]", cls)} sizes="(min-width: 1024px) 60vw, 92vw" /></div>;

const GROUPS: { key: string; title: string; ground: string; node: React.ReactNode; dark?: boolean }[] = [
  { key: "DESIGN", title: "Design", ground: "bg-[#b9cad6]", node: big("turbofan-fan-module") },
  { key: "ANALYSIS", title: "Analysis", ground: "bg-[#1b4c69]", dark: true, node: big("hp-compressor-rotor") },
  { key: "VALIDATION", title: "Validation", ground: "bg-[#d9e1e6]", node: big("intermediate-gearbox") },
  { key: "DOCUMENTATION", title: "Documentation", ground: "bg-black", dark: true, node: <Still id="outline-close" className="object-[58%_50%] lg:translate-x-[14%]" /> },
  { key: "SECTOR", title: "Sector programmes", ground: "bg-[#7f9cad]", node: big("tail-rotor") },
];

/** Five service groups, one viewport and one machine each. Every row states how the service is delivered. */
export default async function ServicesPage() {
  const services = await safe(() => db.service.findMany({ where: { published: true, group: { notIn: ["SOFTWARE", "DIGITAL"] } }, orderBy: { sortOrder: "asc" }, select: { slug: true, title: true, group: true, availability: true } }), []);
  const groups = GROUPS.map((g) => ({ ...g, items: services.filter((s) => s.group === g.key) })).filter((g) => g.items.length);

  return (
    <>
    <Scene dark={false} ground="bg-[#cfdbe3]" backdrop={<Plates items={[{ key: "top", ground: "bg-[#8fabbd]", node: big("main-gearbox") }, ...groups]} />}>
      <Hero>
        <h1 className="text-[clamp(4.4rem,12.6vw,15rem)] font-medium leading-[0.8] tracking-[-0.07em] text-ink">Services</h1>
        <Glass className="w-full max-w-[460px] p-6 [--glass-fill:rgb(255_255_255/0.66)] lg:p-7">
          <p className="text-[17px] font-medium leading-[1.35] tracking-[-0.015em]">Every service states how it is delivered.</p>
          <dl className="mt-4 text-[14px]">
            {(Object.keys(AVAILABILITY) as (keyof typeof AVAILABILITY)[]).map((k) => {
              const a = AVAILABILITY[k];
              return <div key={k} className="flex items-center gap-3 border-t border-ink/20 py-2.5"><a.Icon className="size-4 shrink-0" aria-hidden /><dt className="flex-1">{a.label}</dt><dd className="font-mono">{services.filter((s) => s.availability === k).length}</dd></div>;
            })}
          </dl>
          <div className="mt-5"><Action href="/commission">Submit a brief</Action></div>
        </Glass>
      </Hero>
      {groups.map((g) => (
        <Beat key={g.key} at="bl" aria-labelledby={`g-${g.key}`} className={cn("lg:!items-center", g.dark && "theme-night !bg-transparent")}>
          <Glass className={cn("w-full max-w-[600px] p-5 sm:p-7", g.dark ? "[--glass-fill:rgb(10_18_26/0.7)]" : "[--glass-fill:rgb(255_255_255/0.76)]")}>
            <h2 id={`g-${g.key}`} className="mb-4 text-[clamp(2rem,3.6vw,3.8rem)] font-medium leading-[0.94] tracking-[-0.055em]">{g.title}</h2>
            <ul>
              {g.items.map((s) => {
                const a = availabilityOf(s.availability);
                return (
                  <li key={s.slug} className="border-t border-current/20">
                    <Link href={`/services/${s.slug}`} className="group flex min-h-12 items-center justify-between gap-5 py-2.5 leading-[1.2]">
                      <span className="text-[16px] font-medium tracking-[-0.02em] underline-offset-4 group-hover:underline lg:text-[17px]">{s.title}</span>
                      <span className={cn("flex shrink-0 items-center gap-1.5 text-[12.5px]", s.availability === "IMPLEMENTED" ? cn("font-semibold", g.dark ? "text-[#86c5ec]" : "text-cyan") : "opacity-85")}><a.Icon className="size-3.5" aria-hidden />{a.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Glass>
        </Beat>
      ))}
      {!services.length && <p className="px-10 py-24">Service descriptions have not been published yet.</p>}
    </Scene>
      <Context
        title="How services are delivered"
        lead="Some work runs on our own platform and some is done by engineers in external tools. We label each service so you know which you are buying."
        points={[
          { title: "On the platform", text: "Carried out by Natcadstudios software, with inputs, settings and results recorded." },
          { title: "Engineer-delivered", text: "Carried out by our engineers in professional CAD and analysis tools, then documented." },
          { title: "Planned", text: "Not available yet. We list it so you can see where the platform is going." },
          { title: "Files we accept", text: "STEP, IGES, BREP, STL, OBJ and glTF models, plus PDF, DXF, images and documents." },
        ]}
      />
    </>
  );
}
