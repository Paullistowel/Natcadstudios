"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Stage } from "./stage";
import type { PartRef } from "./scenes";

const GearboxScene = dynamic(() => import("./scenes").then((m) => m.GearboxScene), { ssr: false });

/** The aircraft's main gearbox, live. Drag to turn; the slider separates the parts. */
export function GearboxViewer({ url, still }: { url: string; still: { src: string; width: number; height: number } }) {
  const [spread, setSpread] = useState(0);
  const [part, setPart] = useState<PartRef | null>(null);
  const [live, setLive] = useState(false);
  return (
    <div className="lp-frame flex h-[min(78svh,820px)] min-h-[460px] flex-col !bg-[radial-gradient(ellipse_75%_65%_at_50%_38%,#e4e8eb_0%,#bfc5ca_55%,#9aa1a7_100%)] text-ink">
      <div className="absolute inset-0">
      <Stage
        label="Main gearbox, interactive 3D model. Drag to turn it."
        onLive={setLive}
        className="size-full cursor-grab active:cursor-grabbing"
        still={<Image src={still.src} alt="Main gearbox, CAD render" width={still.width} height={still.height} sizes="(min-width: 1024px) 70vw, 100vw" className="absolute inset-0 m-auto h-[82%] w-auto max-w-[92%] object-contain" />}
      >
        {(ready) => <GearboxScene url={url} spread={spread} selected={part?.id ?? null} onSelect={setPart} ready={ready} />}
      </Stage>
      </div>
      <Link href="/studio/main-gearbox" className="absolute right-5 top-5 z-10 flex min-h-11 items-center gap-2 rounded-[6px] bg-white px-4 text-[15px] font-medium transition-colors duration-200 hover:bg-ink hover:text-white">Open in Studio <ArrowUpRight className="size-4" aria-hidden /></Link>
      {live && (
        <div className="absolute inset-x-5 bottom-5 z-10 rounded-[8px] bg-white px-5 pb-2 pt-4 sm:right-auto sm:w-[380px]">
          <label htmlFor="lp-spread" className="flex min-h-[1.5em] justify-between gap-4 text-[15px] font-medium">
            <span aria-live="polite">{part ? part.name : "Separate the parts"}</span>
            <span className="font-mono text-[13px] text-mist">{part ? part.number : "CHM-420-000"}</span>
          </label>
          <input id="lp-spread" aria-label="Separate the parts" type="range" min={0} max={100} value={Math.round(spread * 100)} onChange={(e) => setSpread(+e.target.value / 100)} className="h-11 w-full cursor-pointer accent-[var(--cta)]" />
        </div>
      )}
    </div>
  );
}
