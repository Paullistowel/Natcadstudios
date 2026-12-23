"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Insets } from "../viewer/types";

/** Gap between floating glass and the window edge, and the sizes of the fixed docks. */
const GAP = 16, RAIL = 72, TOP = 64, DOCK = 60, PHONE_NAV = 64, PHONE_DOCK = 56;
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Which panes are open and how much of the canvas they cover. The canvas is always full screen; the result is
 * published as numbers (camera framing) and as CSS variables (everything floating over the scene).
 *
 *  ≥1100 px  task pane and structure can be open together
 *  768–1099  one pane at a time
 *  <768      the same panes as a bottom sheet
 */
export function useStudioLayout({ paneInitially, structureInitially }: { paneInitially: boolean; structureInitially: boolean }) {
  const [vp, setVp] = useState({ w: 1440, h: 900 });
  const [pane, setPaneState] = useState(paneInitially);
  const [structure, setStructureState] = useState(structureInitially);
  const [sheet, setSheet] = useState(0.46);
  const width = useRef(1440);

  useIsoLayoutEffect(() => {
    const on = () => {
      width.current = window.innerWidth;
      setVp({ w: window.innerWidth, h: window.innerHeight });
    };
    on();
    if (window.innerWidth < 1240) setStructureState(false);
    if (window.innerWidth < 768) setPaneState(false);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const setPane = useCallback((on: boolean) => {
    setPaneState(on);
    if (on && width.current < 1100) setStructureState(false);
  }, []);
  const setStructure = useCallback((on: boolean) => {
    setStructureState(on);
    if (on && width.current < 1100) setPaneState(false);
  }, []);

  const isPhone = vp.w < 768;
  return useMemo(() => {
    const sheetH = isPhone && (pane || structure) ? Math.round(vp.h * sheet) : 0;
    const insets: Insets = isPhone
      ? { left: 0, right: 0, top: 76, bottom: sheetH ? sheetH + PHONE_NAV + 20 : PHONE_NAV + PHONE_DOCK + 36 }
      : { left: GAP + RAIL + (pane ? 340 + 12 : 0), right: structure ? 300 + GAP : 0, top: GAP + TOP, bottom: GAP + DOCK + 12 };
    return {
      insets,
      gizmo: isPhone ? (sheetH ? null : { right: 52, bottom: insets.bottom + 48 }) : { right: insets.right + 72, bottom: 78 },
      vars: { "--in-l": `${insets.left}px`, "--in-r": `${insets.right}px`, "--in-t": `${insets.top}px`, "--in-b": `${insets.bottom}px`, "--sheet": `${Math.round(vp.h * sheet)}px` } as React.CSSProperties,
      paneOpen: pane,
      structureOpen: structure,
      setPane,
      setStructure,
      sheet,
      setSheet,
      isPhone,
    };
  }, [vp, pane, structure, sheet, isPhone, setPane, setStructure]);
}

export type StudioLayoutState = ReturnType<typeof useStudioLayout>;
