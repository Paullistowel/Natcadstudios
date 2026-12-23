import generated from "./models.generated.json";

/**
 * The owner's own 3D models: the SOLIDWORKS helicopter project (part numbers CHM-…) and six earlier STL projects.
 * Renders are in full colour, from the files' own materials (`finish` marks the exceptions). Client-safe. `slug` is also the slug of the matching model in the library, so `/studio/<slug>` opens it.
 *
 * Counts, render sizes and available variants come from `models.generated.json`, which is written by
 * `scripts/render_models/` from the actual files. `parts` counts named components in the file.
 */
export type ModelGroup = "rotor" | "transmission" | "propulsion" | "airframe" | "component" | "medical" | "mechanism";
export type ModelKind = "subassembly" | "part";
/** light: on #eef1f4, dark: on #0a1118, cut: transparent and trimmed tight, macro: tight crop on #0a1118 (heroes only). */
export type RenderVariant = "light" | "dark" | "cut" | "macro";
export type RenderWidth = 1600 | 800;
export type ModelRender = {
  /** 1600px-wide file. */
  src: string;
  /** 800px-wide file. */
  small: string;
  srcSet: string;
  /** Intrinsic size of `src`. light/dark are 4:3, macro 16:10, cut follows the machine's own silhouette. */
  width: number;
  height: number;
};

type Entry = {
  slug: string;
  name: string;
  /** SOLIDWORKS drawing number. Absent for the STL projects. */
  partNumber?: string;
  group: ModelGroup;
  kind: ModelKind;
  /** Primary industry slug (lib/taxonomy.ts). */
  industry: string;
  /** Other industries where this type of part is directly relevant. */
  alsoIndustries?: string[];
  description: string;
};

export type ShowcaseModel = Entry & {
  parts: number;
  triangles: number;
  /** Draco-compressed GLB for live 3D: metres, Y-up. Decode with the local decoder at DRACO_DECODER_PATH. */
  draco: string;
  /** "source": the colours and materials of the SOLIDWORKS file. "applied": a display finish, because STL carries none. */
  finish: "source" | "applied";
  /** Overall size in millimetres, glTF axes (y is up). */
  sizeMm: [number, number, number];
  renders: { light: ModelRender; dark: ModelRender; cut: ModelRender; macro?: ModelRender };
};

export const DRACO_DECODER_PATH = "/draco/";

const sub = (slug: string, name: string, partNumber: string, group: ModelGroup, description: string, alsoIndustries?: string[]): Entry => ({
  slug, name, partNumber, group, kind: "subassembly", industry: "aerospace", description, alsoIndustries,
});
const part = (slug: string, name: string, partNumber: string, group: ModelGroup, description: string, alsoIndustries?: string[]): Entry => ({
  slug, name, partNumber, group, kind: "part", industry: "aerospace", description, alsoIndustries,
});
const GEAR = ["mechanical-manufacturing", "automotive-transport"];
const TURBO = ["energy-power"];

const ENTRIES: Entry[] = [
  // Rotor
  sub("main-rotor", "Main rotor", "CHM-200-000", "rotor", "Four blades, hub, pitch links and swashplate. Lifts and steers the helicopter.", ["mechanical-manufacturing"]),
  sub("tail-rotor", "Tail rotor", "CHM-520-000", "rotor", "Six variable-pitch blades on one hub. Counters main rotor torque.", ["mechanical-manufacturing"]),
  part("main-rotor-hub", "Main rotor hub", "CHM-220-001", "rotor", "Joins the blade grips to the mast."),
  part("main-rotor-mast", "Main rotor mast", "CHM-210-001", "rotor", "Hollow shaft that drives the rotor and carries its lift."),
  part("main-rotor-blade", "Main rotor blade", "CHM-240-001", "rotor", "Aerofoil blade for the main rotor.", ["materials"]),
  part("main-rotor-pitch-housing", "Main rotor pitch housing", "CHM-220-006", "rotor", "Blade grip that turns to change blade pitch."),
  part("swashplate-rotating-ring", "Swashplate rotating ring", "CHM-230-004", "rotor", "Turns with the rotor and passes control inputs to the pitch links.", ["robotics-automation"]),
  part("swashplate-stationary-ring", "Swashplate stationary ring", "CHM-230-002", "rotor", "Tilts and slides with the controls without rotating."),
  part("tail-rotor-hub", "Tail rotor hub", "CHM-520-001", "rotor", "Carries six blade spindles on the output shaft.", ["mechanical-manufacturing"]),
  part("tail-rotor-blade", "Tail rotor blade", "CHM-520-003", "rotor", "Broad fan blade that turns about its root.", ["materials"]),
  part("tail-rotor-pitch-spider", "Tail rotor pitch spider", "CHM-520-004", "rotor", "Slides to set the pitch of all six blades together.", ["robotics-automation"]),

  // Transmission
  sub("main-gearbox", "Main gearbox", "CHM-420-000", "transmission", "Bevel inputs, bull gear and planetary stage reduce engine speed to rotor speed.", GEAR),
  sub("main-gearbox-input-module", "Main gearbox input module", "CHM-420-300", "transmission", "Bevel gears and bearings that bring one engine's drive into the gearbox.", GEAR),
  sub("intermediate-gearbox", "Intermediate gearbox", "CHM-510-001", "transmission", "Turns the tail drive upward into the fin.", GEAR),
  sub("tail-gearbox", "Tail gearbox", "CHM-510-002", "transmission", "Right-angle bevel drive to the tail fan.", GEAR),
  sub("tail-drive-shaft", "Tail drive shaft", "CHM-430-200", "transmission", "Segmented shaft along the tail boom, with couplings and hanger bearings.", GEAR),
  sub("fin-drive-shaft", "Fin drive shaft", "CHM-430-300", "transmission", "Links the intermediate and tail gearboxes.", GEAR),
  part("main-gearbox-case", "Main gearbox case", "CHM-420-101", "transmission", "Holds the gear shafts and bearings in alignment.", GEAR),
  part("planetary-sun-gear", "Planetary sun gear", "CHM-420-501", "transmission", "Central gear that drives every planet.", GEAR),
  part("planet-gear", "Planet gear", "CHM-420-502", "transmission", "Runs between the sun and ring gears, sharing the load.", GEAR),
  part("planetary-ring-gear", "Planetary ring gear", "CHM-420-503", "transmission", "Internal gear that the planets react against.", GEAR),
  part("planet-carrier", "Planet carrier", "CHM-420-504", "transmission", "Collects the planets' orbit as slow, high-torque output.", GEAR),
  part("bull-gear-shaft", "Bull gear shaft", "CHM-420-401", "transmission", "Large gear and shaft that combine the engine inputs.", GEAR),
  part("input-bevel-gear-shaft", "Input bevel gear shaft", "CHM-420-303", "transmission", "Driven bevel gear on the freewheel shaft.", GEAR),
  part("input-bevel-pinion-shaft", "Input bevel pinion shaft", "CHM-420-302", "transmission", "Driving bevel pinion for the engine input.", GEAR),
  part("tail-take-off-idler-gear-shaft", "Tail take-off idler gear shaft", "CHM-420-601", "transmission", "Idler gear that takes drive off for the tail.", GEAR),
  part("intermediate-gearbox-housing", "Intermediate gearbox housing", "CHM-510-101", "transmission", "Fixes the angle between the gearbox's two shafts.", GEAR),
  part("tail-gearbox-output-gear", "Tail gearbox output gear", "CHM-510-203", "transmission", "Bevel gear on the tail fan shaft.", GEAR),
  part("tail-gearbox-input-pinion", "Tail gearbox input pinion", "CHM-510-202", "transmission", "Small bevel gear that drives the output gear.", GEAR),

  // Propulsion
  sub("turbofan-pod", "Turbofan pod", "CHM-300-000", "propulsion", "Side-mounted turbofan in its nacelle, with pylon and mounts.", TURBO),
  sub("turbofan-engine", "Turbofan engine", "CHM-330-000", "propulsion", "Fan, compressor, combustor and turbine on one axis.", TURBO),
  sub("turbofan-fan-module", "Turbofan fan module", "CHM-330-100", "propulsion", "Fan disk, blades and casing.", TURBO),
  sub("pod-mount-system", "Pod mount system", "CHM-310-000", "propulsion", "Pylon, links and pins that hold the pod to the airframe.", ["mechanical-manufacturing"]),
  sub("engine-intake-exhaust-systems", "Engine intake and exhaust systems", "CHM-410-300", "propulsion", "Left and right intake and exhaust ducts with their fasteners.", ["energy-power", "mechanical-manufacturing"]),
  part("turbofan-fan-disk", "Turbofan fan disk", "CHM-330-001", "propulsion", "Slotted disk that retains the fan blade roots.", TURBO),
  part("turbofan-fan-blade", "Turbofan fan blade", "CHM-330-002", "propulsion", "Single fan blade with its root fixing.", ["energy-power", "materials"]),
  part("hp-compressor-rotor", "HP compressor rotor", "CHM-330-030", "propulsion", "Axial stages and a centrifugal impeller on one hub.", TURBO),
  part("hp-turbine-disk", "HP turbine disk", "CHM-330-050", "propulsion", "Drives the high-pressure compressor.", ["energy-power", "materials"]),
  part("lp-turbine-wheel", "LP turbine wheel", "CHM-330-051", "propulsion", "Low-pressure turbine stage that drives the fan.", TURBO),
  part("hp-turbine-nozzle-guide-vane-ring", "HP turbine nozzle guide vane ring", "CHM-330-056", "propulsion", "Fixed vanes that direct gas onto the turbine.", ["energy-power", "materials"]),
  part("combustor-liner", "Combustor liner", "CHM-330-042", "propulsion", "Perforated liner that contains the flame and admits cooling air.", ["energy-power", "materials"]),
  part("nacelle-inlet-cowl", "Nacelle inlet cowl", "CHM-320-001", "propulsion", "Rounded lip that guides air into the fan."),
  part("engine-intake-duct", "Engine intake duct", "CHM-410-010", "propulsion", "Left-hand air intake for the turboshaft engine."),
  part("engine-exhaust-duct", "Engine exhaust duct", "CHM-410-020", "propulsion", "Left-hand duct that turns exhaust away from the airframe."),

  // Airframe
  part("fuselage-shell", "Fuselage shell", "CHM-120-001", "airframe", "Outer skin, and the master surface for the airframe.", ["materials"]),
  sub("canopy", "Canopy", "CHM-130-000", "airframe", "Windshield, side windows and overhead glazing in one frame.", ["materials"]),
  part("canopy-frame", "Canopy frame", "CHM-130-010", "airframe", "Supports the cockpit glazing.", ["civil-structural"]),
  sub("empennage-fan-in-fin-tail", "Empennage, fan-in-fin tail", "CHM-140-000", "airframe", "Fin with built-in fan shroud, stabilisers and dorsal fin."),
  part("fan-in-fin-shroud-ring", "Fan-in-fin shroud ring", "CHM-140-030", "airframe", "Duct ring around the tail fan."),
  part("fan-exit-stator-hub", "Fan exit stator hub", "CHM-140-032", "airframe", "Fixed hub and five vanes behind the tail fan."),
  sub("stub-wings", "Stub wings", "CHM-120-200", "airframe", "Left and right stub wings with skins, spars and ribs.", ["civil-structural"]),
  sub("eo-ir-sensor-turret", "EO/IR sensor turret", "CHM-150-000", "airframe", "Ball housing for camera, infrared and rangefinder windows.", ["robotics-automation"]),
  sub("skid-landing-gear", "Skid landing gear", "CHM-700-000", "airframe", "Skid tubes on two curved cross tubes.", ["civil-structural"]),

  // Earlier projects (STL)
  { slug: "phototherapy-unit-assembly", name: "Phototherapy unit", group: "medical", kind: "subassembly", industry: "biomedical", description: "Wheeled frame with cot tray and overhead lamp." },
  { slug: "phototherapy-lamp-head", name: "Portable phototherapy unit", group: "medical", kind: "subassembly", industry: "biomedical", description: "Cradle and liner under a frame-mounted lamp panel." },
  { slug: "scissor-linkage-assembly", name: "Scissor linkage", group: "mechanism", kind: "subassembly", industry: "mechanical-manufacturing", alsoIndustries: ["robotics-automation", "agriculture"], description: "Folding frame of pinned arms." },
  { slug: "harp-assembly", name: "HARP", group: "mechanism", kind: "subassembly", industry: "biomedical", alsoIndustries: ["robotics-automation"], description: "Hand-worn device: an open cuff with five curved tubes running to finger caps." },
  { slug: "sod-rod-assembly", name: "SOD rod", group: "component", kind: "subassembly", industry: "mechanical-manufacturing", alsoIndustries: ["automotive-transport"], description: "Slender rod assembly, almost a metre long." },
  { slug: "panel-push-button", name: "Panel push button", group: "component", kind: "subassembly", industry: "mechanical-manufacturing", alsoIndustries: ["networking-infrastructure", "robotics-automation"], description: "Threaded panel-mount switch, 15 mm across." },
];

type Meta = { parts: number; triangles: number; sizeMm: number[]; renders: Record<string, number[]> };
const META = generated as unknown as Record<string, Meta>;

/** URL of one render. A model without a `macro` falls back to `dark`. */
export function render(slug: string, variant: RenderVariant = "light", width: RenderWidth = 1600) {
  const v = variant === "macro" && !META[slug]?.renders.macro ? "dark" : variant;
  return `/media/models/${slug}-${v}-${width}.webp`;
}

function renderOf(slug: string, variant: RenderVariant): ModelRender {
  const [width, height] = META[slug].renders[variant];
  const src = render(slug, variant, 1600);
  const small = render(slug, variant, 800);
  return { src, small, srcSet: `${small} 800w, ${src} 1600w`, width, height };
}

export const MODELS: readonly ShowcaseModel[] = ENTRIES.map((e) => {
  const m = META[e.slug];
  return {
    ...e,
    parts: m.parts,
    triangles: m.triangles,
    sizeMm: m.sizeMm as [number, number, number],
    draco: `/models/${e.slug}.glb`,
    finish: e.partNumber ? "source" : "applied",
    renders: {
      light: renderOf(e.slug, "light"),
      dark: renderOf(e.slug, "dark"),
      cut: renderOf(e.slug, "cut"),
      ...(m.renders.macro ? { macro: renderOf(e.slug, "macro") } : {}),
    },
  };
});

const BY_SLUG = new Map(MODELS.map((m) => [m.slug, m]));

/** Look up one model. Throws on an unknown slug, so typos fail at build time. Use `findModel` for user input. */
export function model(slug: string): ShowcaseModel {
  const m = BY_SLUG.get(slug);
  if (!m) throw new Error(`Unknown showcase model: ${slug}`);
  return m;
}

export function findModel(slug: string): ShowcaseModel | undefined {
  return BY_SLUG.get(slug);
}

/** Filter the registry. Models whose primary industry matches come before those that are only relevant to it. */
export function modelsFor({ industry, group, kind }: { industry?: string; group?: ModelGroup; kind?: ModelKind } = {}): ShowcaseModel[] {
  const list = MODELS.filter((m) => (!group || m.group === group) && (!kind || m.kind === kind)
    && (!industry || m.industry === industry || !!m.alsoIndustries?.includes(industry)));
  return industry ? [...list].sort((a, b) => Number(b.industry === industry) - Number(a.industry === industry)) : list;
}
