import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { db } from "@/lib/db";
import { SCREENS, STILLS } from "@/content/film";
import { findModel } from "@/content/models";
import { Glass } from "@/components/brand/glass";
import { Still } from "@/components/brand/film-loop";
import { Action, AvailabilityTag, BackLink, Prose } from "@/components/site/primitives";
import { Context, type Point } from "@/components/site/context";
import { DemoLabel } from "@/components/ui/status";
import { cn } from "@/components/ui/cn";
import { RackClimb } from "@/components/site/inner/kinetic";
import { Part } from "@/components/site/inner/part";
import { Beat, Hero, Scene } from "@/components/site/inner/scene";
import { FieldTurntable } from "@/components/site/inner/turn";
import { serviceFigure } from "@/components/site/inner/service-figures";
import { getPublicModel, getPublicResult, safe } from "@/components/site/data";

export const dynamic = "force-dynamic";

async function getService(slug: string) {
  return db.service.findFirst({ where: { slug, published: true } });
}

const GROUP: Record<string, { label: string; ground: string }> = {
  DESIGN: { label: "Design", ground: "bg-[#b4c7d4]" },
  ANALYSIS: { label: "Analysis", ground: "bg-[#c9d8e1]" },
  VALIDATION: { label: "Validation", ground: "bg-[#9fb7c6]" },
  DOCUMENTATION: { label: "Documentation", ground: "bg-[#c9d8e1]" },
  SECTOR: { label: "Sector programmes", ground: "bg-[#a9bfcc]" },
  SOFTWARE: { label: "Software development", ground: "bg-[#d9d8d4]" },
  DIGITAL: { label: "Digital and technology", ground: "bg-[#d9d8d4]" },
};

/** What a client should send, by service group. */
const INPUTS: Record<string, Point[]> = {
  DESIGN: [
    { title: "The purpose", text: "What the part or product has to do, and where it will be used." },
    { title: "Reference material", text: "Sketches, drawings, photographs, scans or existing CAD files." },
    { title: "Fixed dimensions", text: "Mating parts, mounting points and any size that cannot change." },
    { title: "Manufacture", text: "Preferred process, material and quantity, if you know them." },
  ],
  ANALYSIS: [
    { title: "Geometry", text: "A STEP, IGES or BREP file of the solid part, or a drawing we can model from." },
    { title: "Loads and supports", text: "The forces, pressures or temperatures involved, and how the part is held." },
    { title: "Material", text: "The grade and, where you have them, supplier property values." },
    { title: "Limits", text: "The stress, movement, temperature or frequency that must not be exceeded." },
  ],
  VALIDATION: [
    { title: "Requirements", text: "What must be true for the design to be accepted, with values where possible." },
    { title: "Current design", text: "The model or drawings, and the revision they belong to." },
    { title: "Existing evidence", text: "Earlier calculations, test records or inspection results." },
    { title: "Standards", text: "Any standard or customer specification that applies." },
  ],
  DOCUMENTATION: [
    { title: "The model", text: "Native CAD or STEP files for the parts and assemblies to document." },
    { title: "Drawing standard", text: "Your template, projection method and tolerance scheme." },
    { title: "The audience", text: "Whether it is for manufacture, inspection, assembly or presentation." },
    { title: "Format", text: "The file types and sheet sizes you need back." },
  ],
};
INPUTS.SECTOR = INPUTS.DESIGN;
INPUTS.SOFTWARE = [
  { title: "The task", text: "What people need to do, and what makes it slow or unreliable today." },
  { title: "The users", text: "Who will use it, roughly how many, and on which devices." },
  { title: "Existing systems", text: "Software, files or data it must work with, and who controls access." },
  { title: "Constraints", text: "Deadlines, budget range, and any security or data rules you follow." },
];
INPUTS.DIGITAL = [
  { title: "The aim", text: "What should be different once the work is finished." },
  { title: "Current material", text: "Screens, documents, CAD files or process notes you already have." },
  { title: "The audience", text: "Customers, staff, buyers or reviewers, and what they need to understand." },
  { title: "Decision makers", text: "Who reviews the work, and when their answers are needed." },
];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const s = await getService((await params).slug).catch(() => null);
  return s ? { title: s.title, description: s.summary } : { title: "Service not found" };
}

async function fieldFor(slug: string) {
  const model = await getPublicModel(slug);
  const result = model ? await getPublicResult(model.id) : null;
  return model && result?.fieldFileId ? { model, fileId: result.fieldFileId, study: result.studyName } : null;
}

/** One service: what it is and how it is delivered in the first viewport, what the client receives in the second. */
export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const service = await getService(slug);
  if (!service) notFound();
  const siblings = await db.service.findMany({ where: { published: true, group: service.group, NOT: { id: service.id } }, orderBy: { sortOrder: "asc" }, select: { slug: true, title: true } });
  const group = GROUP[service.group] ?? { label: service.group, ground: "bg-[#b4c7d4]" };
  const figure = serviceFigure(slug, service.group);
  const field = figure?.kind === "field" ? await safe(() => fieldFor(figure.model), null) : null;
  const part = figure?.kind === "part" ? findModel(figure.slug) : null;
  const dark = figure?.kind === "still" || !figure;
  const fill = dark ? "[--glass-fill:rgb(10_18_26/0.72)]" : "[--glass-fill:rgb(255_255_255/0.74)]";
  const caption = field ? `${field.model.name}, ${field.study}` : part ? `Shown: ${part.name}${part.partNumber ? `, ${part.partNumber}` : ""}` : figure?.kind === "screen" ? "Shown: a screen from our own platform" : figure?.kind === "still" ? `Shown: ${STILLS[figure.id].toLowerCase()}` : "Schematic rack elevation";
  const size = service.title.length > 40 ? "text-[clamp(2.2rem,4.6vw,5.2rem)]" : service.title.length > 22 ? "text-[clamp(2.5rem,6vw,6.8rem)]" : "text-[clamp(3rem,8.6vw,9.8rem)]";

  return (
    <>
      <Scene
        dark={dark}
        ground={dark ? "bg-night" : group.ground}
        backdrop={
          field ? <FieldTurntable fileId={field.fileId} from={-40} to={90} tilt={24} at={[0.21, -0.05]} atNarrow={[0, 0.08]} size={0.78} />
            : part ? (
              <div className="absolute inset-0 grid place-items-center max-lg:pb-[26svh] lg:left-[36%]" style={{ transform: "translate3d(calc(var(--p) * -4%), calc(var(--p) * -5%), 0) scale(calc(0.94 + var(--p) * 0.2)) rotate(calc(var(--p) * -5deg))" }}>
                <Part slug={part.slug} priority className="max-h-[40svh] w-auto max-w-[88%] object-contain lg:max-h-[74svh]" sizes="(min-width: 1024px) 60vw, 88vw" />
              </div>
            )
            : figure?.kind === "still" ? <div className="absolute inset-0" style={{ transform: "scale(calc(1 + var(--p) * 0.12))" }}><Still id={figure.id} priority className="object-[60%_50%]" /><div className="absolute inset-0 bg-night/30" /></div>
            : figure?.kind === "screen" ? (
              <div className="absolute inset-0 grid place-items-center max-lg:pb-[30svh] lg:left-[36%] lg:items-end lg:pb-[5svh]" style={{ transform: "translate3d(0, calc(var(--p) * -6%), 0) scale(calc(0.96 + var(--p) * 0.08))" }}>
                {figure.id === "mobile"
                  ? <div className="relative aspect-[390/844] h-[44svh] overflow-hidden rounded-[26px] border-[5px] border-[#22262b] shadow-[0_40px_90px_-40px_rgb(10_14_20/0.6)] lg:h-[74svh]"><Image src={SCREENS.mobile.src} alt={SCREENS.mobile.alt} fill priority sizes="400px" className="object-cover object-top" /></div>
                  : <div className="relative aspect-[16/10] w-[90%] overflow-hidden rounded-[8px] shadow-[0_40px_90px_-40px_rgb(10_14_20/0.6)] lg:w-[100%] lg:translate-x-[4%]"><Image src={SCREENS[figure.id].src} alt={SCREENS[figure.id].alt} fill priority sizes="(min-width: 1024px) 66vw, 90vw" className="object-cover object-left-top" /></div>}
              </div>
            )
            : <RackClimb />
        }
      >
        <Hero>
          <div className={dark ? "text-white" : "text-ink"}>
            <BackLink href="/services" className="mb-4">Services</BackLink>
            <h1 className={cn("max-w-[13ch] font-medium leading-[0.88] tracking-[-0.06em]", size)}>{service.title}</h1>
          </div>
          <Glass className={cn("w-full max-w-[460px] p-6 lg:p-7", fill)}>
            <p className="text-[17px] font-medium leading-[1.35] tracking-[-0.015em]">{service.summary}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3"><Action href="/commission">Request this service</Action><AvailabilityTag availability={service.availability} /></div>
          </Glass>
        </Hero>
        <Beat at="bl">
          <Glass className={cn("w-full max-w-[460px] p-6 lg:p-7", fill)}>
            {service.deliverables.length > 0 && (
              <>
                <h2 className="mb-4 text-[clamp(1.8rem,2.9vw,3rem)] font-medium leading-[0.96] tracking-[-0.05em]">You receive</h2>
                <ul>{service.deliverables.map((d) => <li key={d} className="border-t border-current/20 py-2.5 text-[15px] leading-[1.35]">{d}</li>)}</ul>
              </>
            )}
            <p className="mt-3 text-[13px]">{caption}</p>
            {field && <DemoLabel kind="SYNTHETIC_DEMO" className="mt-2" />}
          </Glass>
        </Beat>
      </Scene>

      <section className="bleed bg-paper">
        <div className="grid gap-x-10 gap-y-14 px-5 py-20 sm:px-8 lg:grid-cols-12 lg:px-10 lg:py-32">
          <div className="lg:col-span-5">
            <h2 className="text-[clamp(2.4rem,5.2vw,5.6rem)] font-medium leading-[0.92] tracking-[-0.055em] text-ink">How we do it</h2>
            {service.availabilityNote && <p className="mt-7 max-w-[42ch] text-[17px] leading-[1.5] text-ink-2">{service.availabilityNote}</p>}
            <div className="mt-8"><Action href="/commission">Request this service</Action></div>
          </div>
          <div className="lg:col-span-6 lg:col-start-7"><Prose text={service.body} className="!text-[17px]" /></div>
        </div>
      </section>
      <Context title="What we need from you" lead="Send what you have. We will ask for anything missing before we quote." points={INPUTS[service.group] ?? INPUTS.DESIGN} className="!bg-pearl" />
      {siblings.length > 0 && (
        <nav aria-labelledby="related" className="px-5 py-16 sm:px-8 lg:px-10 lg:py-24">
          <h2 id="related" className="mb-5 text-[20px] font-medium tracking-[-0.03em] text-ink">More in {group.label.toLowerCase()}</h2>
          <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">{siblings.map((x) => <li key={x.slug} className="border-t border-ink/20"><Link href={`/services/${x.slug}`} className="group flex min-h-14 items-center justify-between gap-4 py-2 text-[16px] text-ink underline-offset-4 hover:underline">{x.title}<ArrowUpRight className="size-4 shrink-0 text-cyan transition-transform duration-300 group-hover:rotate-45" aria-hidden /></Link></li>)}</ul>
        </nav>
      )}
    </>
  );
}
