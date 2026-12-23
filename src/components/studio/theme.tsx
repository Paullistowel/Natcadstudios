"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { cn } from "@/components/ui/cn";
import type { StudioTheme } from "./viewer/types";

const Ctx = createContext<{ theme: StudioTheme; toggle: () => void }>({ theme: "dark", toggle: () => undefined });
export const useStudioTheme = () => useContext(Ctx);

/**
 * Studio theme: dark by default, light on request. The choice is kept in a cookie named after the signed-in user,
 * so the server renders the right theme first time and people sharing a browser keep their own.
 */
export function StudioThemeProvider({ initial, cookieName, children }: { initial: StudioTheme; cookieName: string; children: React.ReactNode }) {
  const [theme, setTheme] = useState<StudioTheme>(initial);
  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      document.cookie = `${cookieName}=${next}; path=/studio; max-age=31536000; samesite=lax`;
      return next;
    });
  }, [cookieName]);
  // Dialogs and toasts are portalled to <body>; the class on <html> gives them the same tokens.
  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle("theme-dark", theme === "dark");
    return () => el.classList.remove("theme-dark");
  }, [theme]);
  const value = useMemo(() => ({ theme, toggle }), [theme, toggle]);
  return (
    <Ctx.Provider value={value}>
      <div data-studio-theme={theme} className={cn("st ws theme-studio min-h-dvh", theme === "dark" && "theme-dark")}>{children}</div>
    </Ctx.Provider>
  );
}
