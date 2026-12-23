import { cn } from "@/components/ui/cn";

type V3 = [number, number, number];

/**
 * Isometric drawing of a revision's real bounding box (source frame, Z-up), drawn to scale.
 * A cheap, honest stand-in for a live thumbnail: it shows true proportions and nothing invented.
 */
export function BboxSchematic({ size, className }: { size: V3 | null; className?: string }) {
  const W = 220;
  const H = 150;
  if (!size || size.some((v) => !Number.isFinite(v) || v < 0)) {
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden>
        <path d={`M${W / 2} 45 l26 15 v30 l-26 15 l-26 -15 v-30z M${W / 2 - 26} 60 l26 15 l26 -15 M${W / 2} 75 v30`} fill="none" stroke="var(--s-line)" strokeWidth="1.2" />
      </svg>
    );
  }
  const max = Math.max(...size, 1e-9);
  // Keep very thin dimensions visible (≥ 4 % of the largest) without misrepresenting the shape much.
  const [dx, dy, dz] = size.map((v) => Math.max(v / max, 0.04)) as V3;
  const c = Math.cos(Math.PI / 6);
  const s = 0.5;
  const P = (x: number, y: number, z: number): [number, number] => [(x - y) * c, (x + y) * s - z];
  const corners = {
    o: P(0, 0, 0),
    x: P(dx, 0, 0),
    y: P(0, dy, 0),
    xy: P(dx, dy, 0),
    z: P(0, 0, dz),
    xz: P(dx, 0, dz),
    yz: P(0, dy, dz),
    xyz: P(dx, dy, dz),
  };
  const pts = Object.values(corners);
  const minX = Math.min(...pts.map((p) => p[0]));
  const maxX = Math.max(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1]));
  const maxY = Math.max(...pts.map((p) => p[1]));
  const k = Math.min((W - 40) / (maxX - minX || 1), (H - 34) / (maxY - minY || 1));
  const ox = (W - (maxX - minX) * k) / 2 - minX * k;
  const oy = (H - (maxY - minY) * k) / 2 - minY * k;
  const T = (p: [number, number]) => `${(ox + p[0] * k).toFixed(1)},${(oy + p[1] * k).toFixed(1)}`;
  const poly = (...ps: [number, number][]) => ps.map(T).join(" ");
  const { o, x, y, xy, z, xz, yz, xyz } = corners;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn("overflow-visible", className)} aria-hidden>
      {/* hidden edges (behind) */}
      <polyline points={poly(x, o, y)} fill="none" stroke="var(--s-line)" strokeWidth="1" strokeDasharray="3 3" />
      <polyline points={poly(o, z)} fill="none" stroke="var(--s-line)" strokeWidth="1" strokeDasharray="3 3" />
      {/* visible faces: top (tinted), front-right, front-left */}
      <polygon points={poly(z, xz, xyz, yz)} className="fill-studio-cyan/[0.10] group-hover:fill-studio-cyan/[0.18] transition-[fill] duration-300" stroke="currentColor" strokeWidth="1.2" />
      <polygon points={poly(x, xy, xyz, xz)} className="fill-studio-cyan/[0.05] group-hover:fill-studio-cyan/[0.10] transition-[fill] duration-300" stroke="currentColor" strokeWidth="1.2" />
      <polygon points={poly(y, xy, xyz, yz)} className="fill-studio-cyan/[0.02]" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}
