"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";

const PartCanvas = dynamic(() => import("../three/part-canvas").then((m) => m.PartCanvas), { ssr: false });

/** Mounts its 3D scene when it comes near the viewport and unmounts it when far away, so pages never hold many GL contexts. */
function Near({ children, className, label }: { children: React.ReactNode; className?: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "300px" });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} role="img" aria-label={label} data-cursor="Drag" className={cn("relative cursor-grab active:cursor-grabbing", className)}>{near && children}</div>;
}

/** One of the owner's showcase models, by its Draco file. */
export function LivePart({ src, label, className, dark, rotation }: { src: string; label: string; className?: string; dark?: boolean; rotation?: [number, number, number] }) {
  return <Near label={label} className={className}><PartCanvas src={src} dark={dark} rotation={rotation} /></Near>;
}
