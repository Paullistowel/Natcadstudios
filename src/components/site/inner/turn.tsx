"use client";

import dynamic from "next/dynamic";
import type { TurnProps } from "../three/turn-canvas";

const Part3D = dynamic(() => import("../three/turn-canvas").then((m) => m.TurnPart), { ssr: false });
const Field3D = dynamic(() => import("../three/turn-canvas").then((m) => m.TurnField), { ssr: false });

/** Scroll-turned model for a Scene backdrop. At most one per page. */
export const Turntable = (p: TurnProps & { src: string }) => <div aria-hidden className="absolute inset-0"><Part3D {...p} /></div>;
export const FieldTurntable = (p: TurnProps & { fileId: string }) => <div aria-hidden className="absolute inset-0"><Field3D {...p} /></div>;
