/**
 * Also here: the pod and HARP turntables and the CAD renders the owner exported from SOLIDWORKS ("modelX acc").
 *
 * The owner's helicopter film (source: "modelX acc/Landing page video demo.mp4"), cut with scripts/video_tool.swift.
 * Loops are silent H.264; `fullFilm` keeps the soundtrack and must only load on request.
 */
export type FilmClip = { src: string; srcMobile?: string; poster: StillId; seconds: number; label: string; alt: string };

export const STILLS = {
  "outline-front": "Line drawing of the helicopter emerging from black",
  "outline-ignite": "Helicopter line drawing beginning to resolve into the finished aircraft",
  "hangar-reveal": "Side profile of the helicopter in a dark hangar",
  "hangar-wide": "The helicopter under strip lighting in a hangar",
  "exploded-wide": "Rotor head, drive train and engine pods lifted away from the airframe",
  "exploded-close": "Exhausts, gearbox and tail drive shaft separated above the fuselage",
  "gearset-macro": "Close view of the main gearbox planetary gearset",
  "gearset-top": "Planetary gears seated in their carrier and ring gear",
  "gearset-low": "Low view across the planetary ring gear",
  "assembled-hangar": "The assembled helicopter, rotor turning in the hangar",
  "hangar-tail": "Rear view past the shrouded tail fan as the hangar opens",
  "rollout-tow": "The helicopter being towed out on its landing platform",
  "helipad-front": "The helicopter on a marked helipad, nose toward camera",
  "helipad-side": "Side profile of the helicopter on the helipad",
  "cockpit-close": "Canopy and rotor head, close",
  "tail-fan": "The shrouded fan-in-fin tail rotor",
  "fan-pod-close": "Side-mounted turbofan pod",
  takeoff: "The helicopter lifting from the helipad",
  flight: "The helicopter in flight, rotor blurred, seen from below",
  "outline-close": "Closing line drawing of the helicopter",
  "chimera-render": "CAD render of the Chimera helicopter, three-quarter view",
  "main-rotor-render": "CAD render of the four-blade main rotor",
  "turbofan-render": "CAD render of the turbofan engine without its nacelle",
  "pod-render": "CAD render of the turbofan pod",
  "intake-render": "CAD render of the engine intake and exhaust ducts",
  "pod-apart": "Turbofan pod separated into nacelle, fan, core and exhaust cone",
  "pod-assembled": "Turbofan pod during assembly",
  "harp-cuff": "HARP model: a cuff with five tubes running to finger caps",
  "harp-side": "HARP model from the side",
  "harp-front": "HARP model, cuff opening in view",
  "reel-chimera": "Chimera helicopter in red and white on a dark studio ground",
  "reel-rotor": "Main rotor head with red pitch links and swashplate",
  "reel-pod": "Turbofan pod with a transparent nacelle showing the fan and engine core",
  "reel-pod-front": "Turbofan pod seen from the inlet",
  "reel-bevel": "Bevel gearbox with a transparent housing",
  "reel-bevel-macro": "Bevel gear and brass pinion in mesh, close view",
  "reel-planetary": "Planetary gearset with four planet gears and a brass sun gear",
  "reel-bicycle": "Orange bicycle with off-road tyres",
  "reel-prosthesis": "Below-knee prosthetic leg with a carbon foot",
  "reel-prosthesis-foot": "Prosthetic foot with its suspension linkage, close view",
  "reel-harp": "HARP hand-worn device with five tubes and finger caps",
  "reel-syringe": "Syringe with a transparent barrel",
  "reel-device": "Handheld electronic device with a transparent cover over its circuit board",
} as const;
export type StillId = keyof typeof STILLS;

export const still = (id: StillId, w: 1920 | 960 = 1920) => `/media/stills/${id}-${w}.webp`;

const clip = (file: string, poster: StillId, seconds: number, label: string): FilmClip => ({
  src: `/media/film/${file}.mp4`, poster, seconds, label, alt: STILLS[poster],
});

export const FILM = {
  hero: { ...clip("hero-1080", "hangar-reveal", 27.4, "Line to machine"), srcMobile: "/media/film/hero-720.mp4" },
  exploded: clip("exploded", "exploded-wide", 4.6, "Assembly, separated"),
  gearset: clip("gearset", "gearset-top", 5.6, "Main gearbox, planetary stage"),
  rollout: clip("rollout", "rollout-tow", 15.8, "Rollout"),
  tailFan: clip("tail-fan", "tail-fan", 2.4, "Fan-in-fin tail"),
  flight: clip("flight", "takeoff", 10, "Lift-off"),
  outlineClose: clip("outline-close", "outline-close", 3.7, "Outline"),
  pod: clip("pod", "pod-render", 21, "Turbofan pod"),
  harp: clip("harp", "harp-cuff", 10, "HARP"),
  fullFilm: clip("full-film", "helipad-side", 88.1, "The full film, with sound"),
} satisfies Record<string, FilmClip>;

/** The main film ("modelX acc/final landing page demo.mp4"): 59.5 s, 4K, loops cleanly. The 2160 file is the untouched original. */
export const REEL = {
  uhd: "/media/showreel/showreel-2160.mp4", // HEVC
  hd: "/media/showreel/showreel-1080.mp4",
  small: "/media/showreel/showreel-540.mp4",
  poster: "reel-chimera" as StillId,
  seconds: 59.5,
  shots: [
    { at: 0, name: "Chimera", href: "/work/chimera-helicopter" },
    { at: 2.8, name: "Rotor head", href: "/work/main-rotor-system" },
    { at: 7.9, name: "Turbofan", href: "/work/turbofan-propulsion-pod" },
    { at: 14.6, name: "Bevel gearbox", href: "/work/main-transmission" },
    { at: 21.4, name: "Planetary gears", href: "/work/main-transmission" },
    { at: 27.6, name: "Bicycle", href: "/work/bicycle" },
    { at: 31.2, name: "Prosthetic leg", href: "/work/prosthetic-leg" },
    { at: 40, name: "HARP", href: "/work/harp" },
    { at: 43.5, name: "Syringe", href: "/work/syringe" },
    { at: 46.2, name: "Handheld device", href: "/work/handheld-device" },
  ],
};

const reel = (file: string, poster: StillId, seconds: number, label: string): FilmClip => ({ src: `/media/showreel/${file}.mp4`, poster, seconds, label, alt: STILLS[poster] });
/** Single shots from the main film. */
export const SHOT = {
  chimera: reel("chimera", "reel-chimera", 2.9, "Chimera"),
  rotor: reel("rotor", "reel-rotor", 4.4, "Rotor head"),
  pod: reel("pod", "reel-pod", 5.8, "Turbofan pod"),
  bevel: reel("bevel", "reel-bevel", 6, "Bevel gearbox"),
  planetary: reel("planetary", "reel-planetary", 5.4, "Planetary gears"),
  bicycle: reel("bicycle", "reel-bicycle", 2.9, "Bicycle"),
  prosthesis: reel("prosthesis", "reel-prosthesis", 7.9, "Prosthetic leg"),
  harp: reel("harp", "reel-harp", 2.8, "HARP"),
  syringe: reel("syringe", "reel-syringe", 2.1, "Syringe"),
  device: reel("device", "reel-device", 9.4, "Handheld device"),
} satisfies Record<string, FilmClip>;

/** Projects shown by film rather than by a library model. */
export const PROJECT_SHOT: Record<string, FilmClip> = {
  "prosthetic-leg": SHOT.prosthesis, bicycle: SHOT.bicycle, "handheld-device": SHOT.device, syringe: SHOT.syringe,
};
/** Real screens of our own platform, captured from the running software. */
export const SCREENS = {
  studio: { src: "/media/ui/ui-studio.webp", alt: "Natcad Studio: a gearbox model open in the browser beside its part list" },
  results: { src: "/media/ui/ui-results.webp", alt: "Natcad Studio: a stress result with its colour scale and controls" },
  library: { src: "/media/ui/ui-library.webp", alt: "Workspace: the model library with search and filters" },
  jobs: { src: "/media/ui/ui-jobs.webp", alt: "Workspace: the simulation job log" },
  mobile: { src: "/media/ui/ui-mobile-home.webp", alt: "Client dashboard on a phone" },
} as const;

/** Projects presented on the landing page. The Work and Industries pages keep their existing selection. */
export const LANDING_ONLY = [...Object.keys(PROJECT_SHOT), "natcad-platform"];
