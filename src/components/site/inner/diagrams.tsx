import { cn } from "@/components/ui/cn";

/** Line drawings for subjects without owner imagery. They are schematics and are always captioned as such. */
const base = "fill-none stroke-current [stroke-linecap:square] [stroke-linejoin:miter]";
const label = "fill-current stroke-none font-mono";

/** Simply supported beam under a uniform load, with its bending moment diagram (parabola, maximum wL²/8 at midspan). */
export function BeamDiagram({ className }: { className?: string }) {
  const arrows = Array.from({ length: 25 }, (_, i) => 60 + i * 45);
  return (
    <svg viewBox="0 0 1200 430" role="img" aria-label="Schematic: simply supported beam under uniform load w over span L, with the bending moment diagram below reaching w L squared over 8 at midspan" className={cn(base, "h-auto w-full", className)} strokeWidth={1.5}>
      <path d="M60 24H1140" />
      {arrows.map((x) => <path key={x} d={`M${x} 24V72M${x - 4} 63L${x} 74L${x + 4} 63`} />)}
      <path d="M40 80H1160V86H40ZM40 116H1160V122H40Z" className="fill-current" strokeWidth={0} />
      <path d="M40 80H1160V122H40ZM40 86H1160M40 116H1160" />
      <path d="M60 122L42 156H78ZM30 156H90M1140 122L1122 156H1158M1122 156H1158" />
      <circle cx="1131" cy="163" r="6" /><circle cx="1149" cy="163" r="6" /><path d="M1110 170H1170" />
      {[34, 46, 58, 70, 82].map((x) => <path key={x} d={`M${x + 6} 157l-9 10`} strokeWidth={1} />)}
      <path d="M60 196V216M1140 196V216M60 206H1140M70 202L60 206L70 210M1130 202L1140 206L1130 210" strokeWidth={1} />
      <path d="M60 262H1140" />
      <path d="M60 262Q600 546 1140 262" className="fill-current" fillOpacity={0.08} />
      <path d="M60 262Q600 546 1140 262" strokeWidth={2.5} />
      <path d="M600 262V404" strokeWidth={1} strokeDasharray="4 6" />
      <g className={label} fontSize="17">
        <text x="1160" y="56">w</text><text x="592" y="196">L</text><text x="614" y="340">wL²/8</text><text x="60" y="250">M</text>
      </g>
    </svg>
  );
}

/** 12U section of a 19-inch rack, front elevation. */
export function RackElevation({ className }: { className?: string }) {
  const U = 34;
  const y = (u: number) => 20 + (12 - u) * U;
  return (
    <svg viewBox="0 0 520 450" role="img" aria-label="Schematic: front elevation of a 12U rack section with patch panels, switches, a shelf and a fan tray" className={cn(base, className)} strokeWidth={1.4}>
      <path d="M60 10H460V440H60ZM86 10V440M434 10V440" />
      {Array.from({ length: 12 }, (_, i) => i + 1).map((u) => (
        <g key={u}>
          <text x="28" y={y(u) + U / 2 + 5} className={label} fontSize="12">{String(u).padStart(2, "0")}</text>
          {[8, 17, 26].map((d) => <g key={d}><path d={`M70 ${y(u) + d}h6M444 ${y(u) + d}h6`} /></g>)}
        </g>
      ))}
      {[12, 11, 9].map((u) => (
        <g key={u}>
          <path d={`M88 ${y(u) + 2}H432V${y(u) + U - 2}H88Z`} className="fill-current" fillOpacity={u === 9 ? 1 : 0.06} />
          {Array.from({ length: 24 }, (_, i) => <path key={i} d={`M${103 + i * 13.4} ${y(u) + 11}h8v11h-8z`} className={u === 9 ? "stroke-paper [.theme-night_&]:stroke-night" : ""} />)}
        </g>
      ))}
      <path d={`M88 ${y(10) + 2}H432V${y(10) + U - 2}H88ZM100 ${y(10) + 17}H420`} strokeDasharray="2 5" />
      <path d={`M88 ${y(6) + 2}H432V${y(5) + U - 2}H88Z`} className="fill-current" fillOpacity={0.06} />
      {Array.from({ length: 4 }, (_, i) => <g key={i}><circle cx={130 + i * 86} cy={y(6) + U} r="26" /><circle cx={130 + i * 86} cy={y(6) + U} r="7" /><path d={`M${104 + i * 86} ${y(6) + U}h52M${130 + i * 86} ${y(6) + U - 26}v52`} strokeWidth={0.8} /></g>)}
      <path d={`M88 ${y(2) + U - 8}H432M88 ${y(2) + U - 2}H432M100 ${y(3)}V${y(2) + U - 8}M420 ${y(3)}V${y(2) + U - 8}`} />
    </svg>
  );
}

/** Parallel implement passes across a field with a headland turn: plan view, used behind agriculture type. */
export function FieldPasses({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1200 600" aria-hidden preserveAspectRatio="xMidYMid slice" className={cn(base, className)} strokeWidth={1.2}>
      {Array.from({ length: 26 }, (_, i) => {
        const o = i * 26;
        return <path key={i} d={`M${-40} ${620 - o * 0.42}C 300 ${560 - o * 0.72}, 620 ${470 - o * 1.02}, 1240 ${440 - o * 1.35}`} />;
      })}
    </svg>
  );
}
