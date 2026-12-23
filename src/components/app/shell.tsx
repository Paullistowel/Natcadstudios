"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Boxes,
  ClipboardCheck,
  Cpu,
  FileText,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Search,
  Server,
  Settings,
  Users,
  X,
} from "lucide-react";
import { LogoMark } from "@/components/ui/logo";
import { cn } from "@/components/ui/cn";
import { Drawer, usePresence } from "./ui/dialog";
import { indicatorStyle, useIndicator } from "./ui/use-indicator";
import { WorkspaceSearch } from "./workspace-search";

const ICONS = {
  dashboard: LayoutDashboard,
  enquiries: Inbox,
  projects: FolderKanban,
  library: Library,
  studio: Boxes,
  jobs: Cpu,
  validation: ClipboardCheck,
  users: Users,
  content: FileText,
  audit: ScrollText,
  system: Server,
  activity: Activity,
} as const;

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; group?: string };
type User = { name: string; email: string; role: string };
type Tip = { label: string; hint?: string; y: number } | null;

export const SIDEBAR_COOKIE = "ws_sidebar";
const ROLE: Record<string, string> = { ADMIN: "Administrator", ENGINEER: "Engineer", CLIENT: "Client" };

function isActive(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(href + "/");
}

function initials(name: string) {
  return name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

const railItem = "relative flex h-10 w-full items-center rounded-full text-[13.5px] transition-colors duration-150";

/** Primary navigation inside the rail. A white plate slides to the active item. */
function RailNav({ items, open, tip }: { items: NavItem[]; open: boolean; tip: (label: string | null, el?: HTMLElement) => void }) {
  const pathname = usePathname();
  const active = items.find((i) => isActive(pathname, i.href))?.href ?? null;
  const { ref, rect } = useIndicator<HTMLDivElement>(`${active}:${open}`);
  const groups = [...new Set(items.map((i) => i.group ?? ""))];
  return (
    <nav aria-label="Workspace">
      <div ref={ref} className="relative">
        <span aria-hidden className="pointer-events-none absolute left-0 right-0 top-0 rounded-full bg-studio-cyan duration-200 ease-[var(--ease-out)]" style={indicatorStyle(rect, "y")} />
        {groups.map((g, gi) => (
          <ul key={g || "main"} aria-label={g || undefined} className={cn("space-y-0.5", gi > 0 && "mt-2 border-t border-studio-line pt-2")}>
            {items.filter((i) => (i.group ?? "") === g).map((i) => {
              const Icon = ICONS[i.icon];
              const on = active === i.href;
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    aria-current={on ? "page" : undefined}
                    aria-label={open ? undefined : i.label}
                    data-active={on}
                    onMouseEnter={(e) => tip(i.label, e.currentTarget)}
                    onMouseLeave={() => tip(null)}
                    onFocus={(e) => tip(i.label, e.currentTarget)}
                    onBlur={() => tip(null)}
                    className={cn(railItem, on ? "text-night" : "text-studio-mute hover:text-white")}
                  >
                    <span className="grid size-10 shrink-0 place-items-center"><Icon className="size-[18px]" strokeWidth={1.75} aria-hidden /></span>
                    {open && <span className="truncate pr-3 font-medium">{i.label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </nav>
  );
}

/**
 * The workspace frame: a black pill rail on desktop (icons, or icons with labels; the choice is remembered in a
 * cookie so the server renders the right width), and a black bar with a full-height menu on small screens.
 */
export function Sidebar({ items, user, initialCollapsed = true }: { items: NavItem[]; user: User; initialCollapsed?: boolean }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [tip, setTip] = useState<Tip>(null);
  const aside = useRef<HTMLElement>(null);
  const open = !collapsed;
  useEffect(() => {
    setMenu(false);
    setTip(null);
  }, [pathname]);

  const toggle = useCallback(() => {
    setTip(null);
    setCollapsed((c) => {
      const next = !c;
      document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  // "[" toggles the rail labels; "/" and Ctrl/Cmd+K open search. Ignored while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
        return;
      }
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (e.key === "[") toggle();
      else if (e.key === "/") {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const showTip = useCallback(
    (label: string | null, el?: HTMLElement, hint?: string) => {
      if (!label || !el || open || !aside.current) return setTip(null);
      const a = aside.current.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      setTip({ label, hint, y: r.top - a.top + r.height / 2 });
    },
    [open],
  );
  const tipProps = (label: string, hint?: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => showTip(label, e.currentTarget, hint),
    onMouseLeave: () => showTip(null),
    onFocus: (e: React.FocusEvent<HTMLElement>) => showTip(label, e.currentTarget, hint),
    onBlur: () => showTip(null),
  });
  const current = items.find((i) => isActive(pathname, i.href))?.label ?? (pathname.startsWith("/app/settings") ? "Settings" : "Workspace");

  return (
    <>
      {/* Small screens: bar and menu */}
      <div className="sticky top-0 z-30 p-2 lg:hidden">
        <div className="glass ws-glass theme-dark flex h-14 items-center justify-between pl-4 pr-1.5 [--r-glass:999px]">
          <Link href="/app" className="flex min-h-11 min-w-0 items-center gap-3 rounded-full" aria-label={`Natcadstudios workspace, ${current}`}>
            <LogoMark className="size-5" />
            <span className="truncate text-[15px] font-medium tracking-[-0.01em]">{current}</span>
          </Link>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setSearch(true)} aria-label="Search" className="grid size-11 place-items-center rounded-full hover:bg-studio-raised"><Search className="size-[18px]" aria-hidden /></button>
            <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" aria-expanded={menu} aria-label="Open navigation" className="grid size-11 place-items-center rounded-full bg-white text-night"><Menu className="size-[18px]" aria-hidden /></button>
          </div>
        </div>
      </div>
      <Drawer open={menu} onClose={() => setMenu(false)} side="right" label="Workspace navigation" className="theme-dark w-full sm:w-96">
        <div className="flex items-center justify-between p-3.5 pl-6">
          <LogoMark className="size-6" />
          <button type="button" onClick={() => setMenu(false)} aria-label="Close navigation" className="grid size-11 place-items-center rounded-full bg-white text-night"><X className="size-[18px]" aria-hidden /></button>
        </div>
        <nav aria-label="Workspace" className="min-h-0 flex-1 overflow-y-auto px-6 pt-4">
          <ul>
            {items.map((i) => {
              const on = isActive(pathname, i.href);
              return (
                <li key={i.href} className="border-t border-studio-line">
                  <Link href={i.href} onClick={() => setMenu(false)} aria-current={on ? "page" : undefined} className={cn("flex min-h-12 items-center justify-between text-[19px] font-medium tracking-[-0.025em]", on ? "text-studio-cyan" : "text-studio-text")}>
                    {i.label}
                    {on && <span aria-hidden className="size-2 rounded-full bg-studio-cyan" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-t border-studio-line px-6 pb-6 pt-4">
          <p className="truncate text-[15px] font-medium">{user.name}</p>
          <p className="truncate text-[13px] text-studio-mute">{user.email} · {ROLE[user.role] ?? user.role}</p>
          <div className="mt-3 flex gap-2">
            <Link href="/app/settings" onClick={() => setMenu(false)} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-studio-metal text-[14px] font-medium"><Settings className="size-4" aria-hidden />Settings</Link>
            <SignOut className="h-11 flex-1 justify-center rounded-full border border-studio-metal text-[14px] font-medium" />
          </div>
        </div>
      </Drawer>

      {/* Desktop rail */}
      <div className={cn("hidden shrink-0 transition-[width] duration-200 ease-[var(--ease-out)] lg:block", open ? "w-[15.5rem]" : "w-[5.25rem]")}>
        <aside ref={aside} data-rail={open ? "open" : "closed"} aria-label="Workspace navigation" className={cn("theme-dark fixed bottom-3 left-3 top-3 z-40 transition-[width] duration-200 ease-[var(--ease-out)]", open ? "w-56" : "w-[3.75rem]")}>
         <div className="glass ws-glass flex h-full flex-col p-2.5 [--r-glass:30px]">
          <Link href="/app" aria-label="Natcadstudios workspace dashboard" className="flex h-10 shrink-0 items-center rounded-full">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-night"><LogoMark className="size-[18px]" /></span>
            {open && <span className="ml-3 text-[19px] font-medium leading-none tracking-[-0.045em]">natcad</span>}
          </Link>
          <button type="button" onClick={() => setSearch(true)} aria-label="Search" aria-keyshortcuts="/ Meta+K Control+K" {...tipProps("Search", "/")} className={cn(railItem, "mt-3 shrink-0 text-studio-mute hover:text-white")}>
            <span className="grid size-10 shrink-0 place-items-center"><Search className="size-[18px]" strokeWidth={1.75} aria-hidden /></span>
            {open && <><span className="font-medium">Search</span><kbd className="ml-auto mr-4 font-mono text-[12px]">/</kbd></>}
          </button>
          <div className="mt-2 min-h-0 flex-1 overflow-y-auto overflow-x-hidden border-t border-studio-line pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" onScroll={() => setTip(null)}>
            <RailNav items={items} open={open} tip={showTip} />
          </div>
          <div className="shrink-0 border-t border-studio-line pt-2">
            <button type="button" onClick={toggle} aria-expanded={open} aria-label={open ? "Hide navigation labels" : "Show navigation labels"} aria-keyshortcuts="[" {...tipProps("Show labels", "[")} className={cn(railItem, "text-studio-mute hover:text-white")}>
              <span className="grid size-10 shrink-0 place-items-center">{open ? <PanelLeftClose className="size-[18px]" strokeWidth={1.75} aria-hidden /> : <PanelLeftOpen className="size-[18px]" strokeWidth={1.75} aria-hidden />}</span>
              {open && <><span className="font-medium">Hide labels</span><kbd className="ml-auto mr-4 font-mono text-[12px]">[</kbd></>}
            </button>
            <UserMenu user={user} open={open} />
          </div>
         </div>
          {tip && (
            <span aria-hidden className="ws-fade-in pointer-events-none absolute left-full ml-3 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-night px-3.5 py-2 text-[13px] font-medium text-white" style={{ top: tip.y }}>
              {tip.label}
              {tip.hint && <span className="font-mono text-[12px] text-studio-mute">{tip.hint}</span>}
            </span>
          )}
        </aside>
      </div>
      <WorkspaceSearch open={search} onClose={() => setSearch(false)} />
    </>
  );
}

function SignOut({ className, role }: { className?: string; role?: "menuitem" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      role={role}
      disabled={pending}
      className={cn("flex items-center gap-2.5 disabled:opacity-60", className)}
      onClick={async () => {
        setPending(true);
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
        router.replace("/login");
        router.refresh();
      }}
    >
      <LogOut className="size-4" aria-hidden /> {pending ? "Signing out" : "Sign out"}
    </button>
  );
}

function UserMenu({ user, open: railOpen }: { user: User; open: boolean }) {
  const [open, setOpen] = useState(false);
  const { mounted, state } = usePresence(open, 180);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const close = useCallback((focusTrigger: boolean) => {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close(true);
      } else if (e.key === "Tab") close(false);
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])];
        if (!items.length) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // Focus the first item once the menu is rendered.
  useEffect(() => {
    if (open && mounted) menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open, mounted]);

  const item = "flex h-10 w-full items-center gap-2.5 rounded-full px-3.5 text-[13.5px] font-medium text-white hover:bg-studio-raised focus-visible:bg-studio-raised";
  return (
    <div ref={ref} className="relative mt-1">
      <button ref={trigger} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Account: ${user.name}`} onClick={() => setOpen((o) => !o)} className={cn(railItem, "text-left hover:bg-studio-raised", open && "bg-studio-raised")}>
        <span className="grid size-10 shrink-0 place-items-center"><span className="grid size-9 place-items-center rounded-full border border-white/60 text-[12px] font-medium text-white" aria-hidden>{initials(user.name)}</span></span>
        {railOpen && (
          <span className="ml-1 min-w-0 pr-3 leading-tight">
            <span className="block truncate font-medium text-white">{user.name}</span>
            <span className="block text-[12px] text-studio-mute">{ROLE[user.role] ?? user.role}</span>
          </span>
        )}
      </button>
      {mounted && (
        <div ref={menu} role="menu" aria-label="Account" data-state={state} className="ws-popover absolute bottom-0 left-full z-40 ml-5 w-64 rounded-[24px] bg-night p-2">
          <div className="px-3.5 pb-3 pt-2.5">
            <p className="truncate text-[14px] font-medium text-white">{user.name}</p>
            <p className="truncate text-[12.5px] text-studio-mute">{user.email}</p>
            <p className="mt-1 text-[12.5px] text-studio-mute">{ROLE[user.role] ?? user.role}</p>
          </div>
          <div className="border-t border-studio-line pt-2">
            <Link role="menuitem" href="/app/settings" onClick={() => setOpen(false)} className={item}><Settings className="size-4" aria-hidden /> Account settings</Link>
            <SignOut role="menuitem" className={item} />
          </div>
        </div>
      )}
    </div>
  );
}
