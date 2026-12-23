"use client";

/**
 * Site chrome in liquid glass: a small home capsule and a sign-in disc on the left edge, the navigation bar, and the
 * full-screen menu.
 *
 * ── Contract for page authors ────────────────────────────────────────────────────────────────────────────
 *   ≥1024px   Home capsule top left, sign-in disc bottom left, navigation fixed top right with every main destination
 *             visible. `#main` is already padded by `var(--rail)`, so ordinary content never sits under the left edge.
 *   <1024px   One bar at the bottom of the screen holds the lot. The site footer already leaves room for it. Page
 *             tops start at 0.
 *
 * CSS variables (chrome.css, on :root):
 *   --header-h     top space the navigation takes on desktop (0px below 1024px)
 *   --rail         inline-start margin for the capsule (0px below 1024px), already applied to #main
 *   --rail-gap     margin around the chrome; use the same value as the page margin of large frames
 *   --bar          bottom space the bar takes below 1024px (0px on desktop); use it for sticky bottom actions
 *   --cta          oxblood for the one primary action in a view
 *
 * Full-bleed sections: add `bleed` to a direct section so its background runs under the capsule to the edge, or
 * `-ml-[var(--rail)]` for film and images that need no inner padding.
 *
 * Tint: mark dark sections and film with `data-header-theme="dark"`. Each control turns to dark glass while its centre
 * is over one. A bright stretch inside a dark section can opt back out with `data-header-theme="light"`.
 * ─────────────────────────────────────────────────────────────────────────────────────────────────────────
 */

import "./chrome.css";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Menu, UserRound, X } from "lucide-react";
import { LogoMark } from "@/components/ui/logo";
import { cn } from "@/components/ui/cn";
import { gsap, prefersReducedMotion } from "@/lib/motion";
import { useOnDark } from "./use-on-dark";

export const NAV = [
  { href: "/services", label: "Services" },
  { href: "/industries", label: "Industries" },
  { href: "/work", label: "Work" },
  { href: "/studio", label: "Studio" },
  { href: "/process", label: "Process" },
  { href: "/about", label: "About" },
] as const;

export type ChromeAccount = { name: string } | null;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "N";
const glass = "glass chrome-glass";
const cta = "flex items-center justify-center rounded-full bg-[var(--cta)] font-medium text-white transition-colors duration-200 hover:bg-[#a31c30]";

function MenuButton({ open, onClick, className }: { open: boolean; onClick: () => void; className?: string }) {
  return (
    <button type="button" data-menu-toggle onClick={onClick} aria-expanded={open} aria-controls="site-menu" aria-haspopup="dialog" aria-label={open ? "Close menu" : "Open menu"} className={cn("grid shrink-0 place-items-center rounded-full transition-colors duration-200 hover:bg-current/10", className)}>
      {open ? <X className="size-5" strokeWidth={1.75} aria-hidden /> : <Menu className="size-5" strokeWidth={1.75} aria-hidden />}
    </button>
  );
}

export function SiteHeader({ account = null }: { account?: ChromeAccount }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const home = useRef<HTMLAnchorElement>(null);
  const user = useRef<HTMLAnchorElement>(null);
  const bar = useRef<HTMLElement>(null);
  const dock = useRef<HTMLElement>(null);
  useOnDark([home, user, bar, dock], pathname);

  const active = useCallback((href: string) => pathname === href || pathname.startsWith(href + "/"), [pathname]);
  /** The toggle that is on screen: in the desktop bar, or in the bottom bar below 1024px. */
  const toggleEl = () => [...(root.current?.querySelectorAll<HTMLElement>("[data-menu-toggle]") ?? [])].find((b) => b.getClientRects().length > 0) ?? null;
  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => toggleEl()?.focus());
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const el = menu.current!;
    const tween = prefersReducedMotion() ? undefined : gsap.from(el, { autoAlpha: 0, duration: 0.25, ease: "power2.out" });
    document.documentElement.classList.add("menu-open");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab") return;
      const t = toggleEl();
      const items = [...(t ? [t] : []), ...el.querySelectorAll<HTMLElement>("a[href]")].filter((x) => x.getClientRects().length > 0);
      const i = items.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      tween?.kill();
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("menu-open");
    };
  }, [open, close]);

  const toggle = () => (open ? close() : setOpen(true));
  const closeIfHere = (href: string) => () => { if (pathname === href) close(); };
  const accountHref = account ? "/app" : "/login";

  return (
    <div ref={root} data-site-rail className="contents">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-white focus:px-5 focus:py-3 focus:text-sm focus:font-medium focus:text-ink">
        Skip to content
      </a>

      <header className="contents">
        <Link ref={home} href="/" aria-label="Natcadstudios home" className={cn(glass, "!fixed left-[var(--rail-gap)] top-[var(--rail-gap)] z-50 hidden w-[var(--rail-w)] flex-col items-center gap-4 pb-6 pt-[calc((var(--rail-w)-24px)/2)] lg:flex")}>
          <LogoMark className="size-6" />
          <span className="rotate-180 text-[14px] font-medium [writing-mode:vertical-rl]">Natcadstudios</span>
        </Link>
        <Link ref={user} href={accountHref} aria-label={account ? `Your workspace, ${account.name}` : "Client sign in"} title={account ? "Your workspace" : "Client sign in"} className={cn(glass, "!fixed bottom-[var(--rail-gap)] left-[var(--rail-gap)] z-50 hidden size-[var(--rail-w)] place-items-center text-[14px] font-medium lg:grid")}>
          {account ? initials(account.name) : <UserRound className="size-5" strokeWidth={1.6} aria-hidden />}
        </Link>

        <nav ref={bar} aria-label="Main" className={cn(glass, "!fixed right-[var(--rail-gap)] top-[var(--rail-gap)] z-[70] hidden h-[var(--nav-h)] items-center p-1.5 pl-3 lg:flex")}>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined} className="flex h-full items-center rounded-full px-3 text-[14.5px] font-medium transition-colors duration-200 hover:bg-current/10 aria-[current]:bg-current/12 xl:px-4">
              {n.label}
            </Link>
          ))}
          <Link href="/commission" className={cn(cta, "ml-2 h-full px-5 text-[14.5px] xl:px-6")}>Commission a project</Link>
          <MenuButton open={open} onClick={toggle} className="ml-1 aspect-square h-full" />
        </nav>

        <nav ref={dock} aria-label="Main" className={cn(glass, "!fixed inset-x-[var(--rail-gap)] bottom-[calc(var(--rail-gap)+env(safe-area-inset-bottom,0px))] z-[70] mx-auto flex h-[var(--nav-h)] max-w-[720px] items-center p-1.5 lg:hidden")}>
          <Link href="/" aria-label="Natcadstudios home" className="grid size-12 shrink-0 place-items-center rounded-full"><LogoMark className="size-6" /></Link>
          <div className="hidden flex-1 items-center justify-center sm:flex">
            {NAV.filter((n) => n.href !== "/about").map((n) => (
              <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined} className="flex h-12 items-center rounded-full px-3 text-[14.5px] font-medium aria-[current]:bg-current/12 md:px-4">{n.label}</Link>
            ))}
          </div>
          <Link href="/commission" className={cn(cta, "h-12 px-5 text-[14.5px] max-sm:mx-1 max-sm:flex-1")}><span>Commission<span className="sm:hidden"> a project</span></span></Link>
          <MenuButton open={open} onClick={toggle} className="size-12" />
        </nav>
      </header>

      {open && (
        <div ref={menu} id="site-menu" role="dialog" aria-modal="true" aria-label="Site menu" className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-[rgb(10_17_24/0.84)] text-white backdrop-blur-2xl backdrop-saturate-150">
          <div className="flex min-h-full flex-col justify-between gap-10 px-5 pb-[calc(var(--bar)+20px)] pt-8 sm:px-10 lg:pb-10 lg:pl-[calc(var(--rail)+2.4vw)] lg:pt-10">
            <nav aria-label="All pages">
              <ul>
                {NAV.map((n, i) => (
                  <li key={n.href}>
                    <Link href={n.href} autoFocus={i === 0} aria-current={active(n.href) ? "page" : undefined} onClick={closeIfHere(n.href)} className="block w-fit text-[clamp(3rem,min(15vw,12.4dvh),9.5rem)] font-medium leading-[1.04] tracking-[-0.05em] transition-colors duration-200 hover:text-lime focus-visible:outline-white aria-[current]:text-lime">
                      {n.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <ul className="flex flex-wrap gap-x-8 text-[16px]">
              {[
                { href: "/commission/status", label: "Enquiry status" },
                { href: accountHref, label: account ? "Your workspace" : "Client sign in" },
                { href: "/privacy", label: "Privacy" },
              ].map((l) => (
                <li key={l.href}><Link href={l.href} onClick={closeIfHere(l.href)} className="flex min-h-11 items-center underline-offset-[6px] hover:underline">{l.label}</Link></li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
