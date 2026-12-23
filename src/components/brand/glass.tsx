"use client";

import { useEffect } from "react";
import { cn } from "@/components/ui/cn";

/** Edge-lens displacement: neutral (128) in the middle, pushing inward near each edge. One map per axis. */
const map = (axis: "x" | "y") => {
  const c = (v: number) => (axis === "x" ? `rgb(${v},128,128)` : `rgb(128,${v},128)`);
  const dir = axis === "x" ? "x1='0' y1='0' x2='1' y2='0'" : "x1='0' y1='0' x2='0' y2='1'";
  const e = axis === "x" ? 7 : 14;
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256' preserveAspectRatio='none'><linearGradient id='g' ${dir}><stop offset='0' stop-color='${c(255)}'/><stop offset='${e}%' stop-color='${c(128)}'/><stop offset='${100 - e}%' stop-color='${c(128)}'/><stop offset='1' stop-color='${c(0)}'/></linearGradient><rect width='256' height='256' fill='url(#g)'/></svg>`,
  )}`;
};

/** Mounted once in the root layout. Chromium is the only engine that renders an SVG filter as a backdrop. */
export function GlassDefs() {
  useEffect(() => {
    const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands;
    if (brands?.some((b) => b.brand === "Chromium")) document.documentElement.dataset.refract = "";
  }, []);
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <filter id="liquid-glass" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
        <feImage href={map("x")} preserveAspectRatio="none" result="mx" />
        <feImage href={map("y")} preserveAspectRatio="none" result="my" />
        <feDisplacementMap in="SourceGraphic" in2="mx" scale="56" xChannelSelector="R" yChannelSelector="B" result="dx" />
        <feDisplacementMap in="dx" in2="my" scale="56" xChannelSelector="B" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

/** A liquid-glass panel. `clear` for controls directly on film, default for anything holding text. */
export function Glass({ clear, className, ...rest }: React.HTMLAttributes<HTMLDivElement> & { clear?: boolean }) {
  return <div className={cn("glass", clear && "glass-clear", className)} {...rest} />;
}
