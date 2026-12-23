/**
 * Viridis colour map (matplotlib, van der Walt & Smith). Chosen because it is perceptually uniform
 * (equal steps in value read as equal steps in colour), monotonic in lightness, and remains legible
 * for the common forms of colour-vision deficiency and in greyscale — unlike rainbow/jet.
 * 17 anchor colours sampled from the reference table, linearly interpolated in sRGB.
 */
const VIRIDIS: [number, number, number][] = [
  [0.267004, 0.004874, 0.329415],
  [0.282327, 0.094955, 0.417331],
  [0.278826, 0.17549, 0.483397],
  [0.258965, 0.251537, 0.524736],
  [0.229739, 0.322361, 0.545706],
  [0.199430, 0.387607, 0.554642],
  [0.172719, 0.448791, 0.557885],
  [0.149039, 0.508051, 0.557250],
  [0.127568, 0.566949, 0.550556],
  [0.120638, 0.625828, 0.533488],
  [0.157851, 0.683765, 0.501686],
  [0.246070, 0.738910, 0.452024],
  [0.369214, 0.788888, 0.382914],
  [0.515992, 0.831158, 0.294279],
  [0.678489, 0.863742, 0.189503],
  [0.845561, 0.887322, 0.099702],
  [0.993248, 0.906157, 0.143936],
];

export const COLORMAP_NAME = "viridis";

/** t in [0,1] → linear-interpolated sRGB triple in [0,1]. */
export function viridis(t: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const x = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (VIRIDIS.length - 1);
  const i = Math.min(VIRIDIS.length - 2, Math.floor(x));
  const f = x - i;
  const a = VIRIDIS[i];
  const b = VIRIDIS[i + 1];
  out[0] = a[0] + (b[0] - a[0]) * f;
  out[1] = a[1] + (b[1] - a[1]) * f;
  out[2] = a[2] + (b[2] - a[2]) * f;
  return out;
}

/** Normalised value, optionally quantised into `bands` discrete levels (band centre colour). */
export function normalise(v: number, min: number, max: number, bands: number | null): number {
  const span = max - min;
  let t = span > 0 ? (v - min) / span : 0;
  t = Math.min(1, Math.max(0, t));
  if (bands && bands > 1) {
    const k = Math.min(bands - 1, Math.floor(t * bands));
    t = (k + 0.5) / bands;
  }
  return t;
}

/** CSS gradient for the legend (continuous) or hard-stop bands. */
export function legendGradient(bands: number | null): string {
  if (bands && bands > 1) {
    const stops: string[] = [];
    for (let k = 0; k < bands; k++) {
      const c = viridis((k + 0.5) / bands).map((x) => Math.round(x * 255)).join(",");
      stops.push(`rgb(${c}) ${(k / bands) * 100}%`, `rgb(${c}) ${((k + 1) / bands) * 100}%`);
    }
    return `linear-gradient(to top, ${stops.join(", ")})`;
  }
  const stops = Array.from({ length: 11 }, (_, k) => {
    const c = viridis(k / 10).map((x) => Math.round(x * 255)).join(",");
    return `rgb(${c}) ${k * 10}%`;
  });
  return `linear-gradient(to top, ${stops.join(", ")})`;
}

/** sRGB [0,1] → linear, for writing into a three.js colour attribute (renderer outputs sRGB). */
export function srgbToLinear(c: number) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
