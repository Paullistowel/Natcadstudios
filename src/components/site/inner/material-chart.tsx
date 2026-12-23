export type MaterialPoint = { name: string; category: string; density: number; modulus: number };

/** Stiffness against density for the platform's material library, both axes logarithmic. Values are indicative handbook data. */
export function MaterialChart({ rows }: { rows: MaterialPoint[] }) {
  const W = 1000, H = 520, L = 60, B = 46;
  const lx = (v: number) => L + ((Math.log10(v) - Math.log10(800)) / (Math.log10(10000) - Math.log10(800))) * (W - L - 20);
  const ly = (v: number) => H - B - ((Math.log10(v) - Math.log10(1)) / (Math.log10(400) - Math.log10(1))) * (H - B - 20);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Chart of Young's modulus against density for the material library; the same values are in the table that follows" className="h-auto w-full fill-current text-ink max-sm:hidden">
        {[1, 10, 100].map((v) => <g key={v}><path d={`M${L} ${ly(v)}H${W}`} className="stroke-line" /><text x="0" y={ly(v) + 4} fontSize="13" className="fill-mist font-mono">{v}</text></g>)}
        {[1000, 2000, 5000, 10000].map((v) => <g key={v}><path d={`M${lx(v)} 10V${H - B}`} className="stroke-line" /><text x={lx(v)} y={H - 20} textAnchor={v === 10000 ? "end" : "middle"} fontSize="13" className="fill-mist font-mono">{v.toLocaleString("en-GB")}</text></g>)}
        {rows.map((r) => {
          const below = /6061|316|PA12/.test(r.name);
          const left = /S355|316|Ti-6/.test(r.name);
          return (
            <g key={r.name}>
              <circle cx={lx(r.density)} cy={ly(r.modulus / 1000)} r="9" className={r.category === "POLYMER" ? "fill-paper stroke-ink" : "fill-ink"} strokeWidth={2} />
              <text x={lx(r.density) + (left ? -16 : 16)} y={ly(r.modulus / 1000) + (below ? 24 : -8)} textAnchor={left ? "end" : "start"} fontSize="15" fontWeight="500">{r.name}</text>
            </g>
          );
        })}
      </svg>
      <table className="mt-6 w-full border-collapse text-left text-[14px]">
        <thead><tr className="border-b border-ink text-[13px]"><th scope="col" className="py-2 pr-3 font-semibold">Material</th><th scope="col" className="py-2 pr-3 text-right font-semibold">Density, kg/m³</th><th scope="col" className="py-2 text-right font-semibold">Modulus, GPa</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name} className="border-b border-line"><th scope="row" className="py-2.5 pr-3 font-medium text-ink">{r.name}</th><td className="py-2.5 pr-3 text-right font-mono">{r.density.toLocaleString("en-GB")}</td><td className="py-2.5 text-right font-mono">{(r.modulus / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
