"use client";

import Link from "next/link";
import { Camera, Keyboard, ListTree, Moon, Sun, UserRound } from "lucide-react";
import { Glass } from "@/components/brand/glass";
import { useStudioTheme } from "../theme";
import { IconButton, Tip } from "../ui";

export function ThemeButton() {
  const { theme, toggle } = useStudioTheme();
  const label = theme === "dark" ? "Light theme" : "Dark theme";
  return (
    <span data-theme-toggle className="contents">
      <IconButton label={label} onClick={toggle}>
        {theme === "dark" ? <Sun className="size-[18px]" strokeWidth={1.6} aria-hidden /> : <Moon className="size-[18px]" strokeWidth={1.6} aria-hidden />}
      </IconButton>
    </span>
  );
}

/** Structure, image export and account, top right. */
export function UtilityDock({ structureOpen, onStructure, onScreenshot, canCapture, onHelp, signedIn, slug }: { structureOpen: boolean; onStructure: () => void; onScreenshot: () => void; canCapture: boolean; onHelp: () => void; signedIn: boolean; slug: string }) {
  const icon = "size-[18px]";
  return (
    <Glass role="toolbar" aria-label="Studio" className="z-30 top-3 right-3 md:top-4 md:right-4 flex p-1.5">
      <IconButton label="Structure" active={structureOpen} onClick={onStructure}><ListTree className={icon} strokeWidth={1.6} aria-hidden /></IconButton>
      <IconButton label="Save image" disabled={!canCapture} onClick={onScreenshot}><Camera className={icon} strokeWidth={1.6} aria-hidden /></IconButton>
      <ThemeButton />
      <IconButton label="Shortcuts" onClick={onHelp} className="max-md:hidden"><Keyboard className={icon} strokeWidth={1.6} aria-hidden /></IconButton>
      <Link href={signedIn ? "/app" : `/login?next=/studio/${slug}`} aria-label={signedIn ? "Workspace" : "Sign in"} className="st-tip-host relative max-md:hidden inline-grid place-items-center size-9 rounded-full hover:bg-studio-text/10 transition-colors">
        <UserRound className={icon} strokeWidth={1.6} aria-hidden />
        <Tip label={signedIn ? "Workspace" : "Sign in"} />
      </Link>
    </Glass>
  );
}
