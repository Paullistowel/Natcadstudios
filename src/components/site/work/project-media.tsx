import Image from "next/image";
import { FilmScroll } from "@/components/brand/film-scroll";
import { FilmLoop } from "@/components/brand/film-loop";
import { Glass } from "@/components/brand/glass";
import { Beat } from "@/components/site/inner/scene";
import { FILM, SCREENS, SHOT, still, STILLS, type FilmClip, type StillId } from "@/content/film";

type Plate = { screen: keyof typeof SCREENS; title: string; text: string } | { still: StillId; title: string; text: string } | { clip: FilmClip; title: string; text: string };

/** SOLIDWORKS exports and film clips that belong to one project. Projects without any are shown by their live model alone. */
const PLATES: Record<string, Plate[]> = {
  "chimera-helicopter": [
    { still: "chimera-render", title: "Complete aircraft", text: "Rotor, twin pods, enclosed tail fan and skid gear in one master assembly, CHM-000-000." },
    { still: "intake-render", title: "Intake and exhaust", text: "Ducts for the two turboshaft engines, modelled as matched left and right sets." },
  ],
  "main-rotor-system": [{ still: "main-rotor-render", title: "Rotor assembly", text: "Four blades on a common hub, with the swashplate and pitch links below it." }],
  "main-transmission": [{ clip: FILM.gearset, title: "Planetary stage", text: "Planet gears turn between the sun and the fixed ring, carrying the output to the mast." }],
  "turbofan-propulsion-pod": [{ still: "turbofan-render", title: "Engine", text: "The turbofan with its nacelle removed: fan, casing and exhaust on one axis." }],
  "prosthetic-leg": [{ still: "reel-prosthesis-foot", title: "Foot and ankle", text: "A split carbon sole over a sprung linkage. The linkage absorbs impact as the foot lands." }],
  "handheld-device": [{ clip: SHOT.device, title: "Inside the case", text: "The board, buttons and fixings are modelled with the case, so clearances can be checked at any point." }],
  "natcad-platform": [
    { screen: "results", title: "Simulation results", text: "Stress, temperature and vibration results with their colour scale, limits and inputs." },
    { screen: "library", title: "Model library", text: "Every model with its revisions, ownership and visibility, searchable and filtered." },
    { screen: "jobs", title: "Job log", text: "Simulations run on separate workers. The log shows progress, time and outcome for each." },
  ],
  "fan-in-fin-tail": [{ clip: FILM.tailFan, title: "In the fin", text: "The fan runs inside a shroud at the base of the fin." }],
};

const Head = ({ title, text }: { title: string; text: string }) => (
  <div className="max-w-[44ch]"><h2 className="text-[clamp(1.6rem,2.6vw,2.8rem)] font-medium leading-[1] tracking-[-0.045em] text-ink">{title}</h2><p className="mt-3 text-[17px] leading-[1.5] text-ink-2">{text}</p></div>
);

function Sequence({ sequence, poster, first, last }: { sequence: "pod" | "harp"; poster: StillId; first: Omit<Extract<Plate, { still: StillId }>, "still">; last: Omit<Extract<Plate, { still: StillId }>, "still"> }) {
  const Cap = ({ title, text }: { title: string; text: string }) => <Glass className="max-w-[420px] p-6 [--glass-fill:rgb(255_255_255/0.72)] lg:p-7"><h2 className="text-[clamp(1.8rem,2.9vw,3rem)] font-medium leading-[0.96] tracking-[-0.05em]">{title}</h2><p className="mt-3 text-[16px] leading-[1.45]">{text}</p></Glass>;
  return (
    <FilmScroll sequence={[sequence]} poster={poster} shade="transparent" className="bleed text-ink [&>div:first-child]:-ml-[var(--rail)]">
      <Beat at="bl"><Cap {...first} /></Beat>
      <Beat at="br" tall><Cap {...last} /></Beat>
    </FilmScroll>
  );
}

export function ProjectMedia({ slug }: { slug: string }) {
  return (
    <>
      {slug === "turbofan-propulsion-pod" && <Sequence sequence="pod" poster="pod-assembled" first={{ title: "Taken apart", text: "The inlet, cowls, engine and tail cone separate in the order they are fitted." }} last={{ title: "Back together", text: "The same components close into one pod, ready to mount to the airframe." }} />}
      {slug === "harp" && <Sequence sequence="harp" poster="harp-cuff" first={{ title: "Worn on the hand", text: "The open cuff sits at the wrist. A tube runs from it to each finger and the thumb." }} last={{ title: "Seen all round", text: "A full turn shows the gap in the cuff and the clearance over the palm." }} />}
      {(PLATES[slug] ?? []).map((m, i) => (
        <section key={m.title} className="bleed bg-pearl">
          <div className="grid items-end gap-x-10 gap-y-7 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:px-10 lg:py-20">
            <div className={`relative overflow-hidden rounded-[var(--r-frame)] bg-white lg:col-span-9 ${"clip" in m ? "aspect-video" : ""} ${i % 2 ? "lg:order-2" : ""}`}>
              {"screen" in m ? <Image src={SCREENS[m.screen].src} alt={SCREENS[m.screen].alt} width={2000} height={1250} sizes="(min-width: 1024px) 70vw, 100vw" className="h-auto w-full" /> : "clip" in m ? <FilmLoop clip={m.clip} colour sizes="(min-width: 1024px) 70vw, 100vw" /> : <Image src={still(m.still)} alt={STILLS[m.still]} width={1920} height={1440} sizes="(min-width: 1024px) 70vw, 100vw" className="h-auto w-full" />}
            </div>
            <div className="lg:col-span-3"><Head title={m.title} text={m.text} /></div>
          </div>
        </section>
      ))}
    </>
  );
}
