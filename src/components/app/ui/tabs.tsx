"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { cn } from "@/components/ui/cn";

export type LinkTab = { href: string; label: React.ReactNode; active: boolean; key: string; count?: number | null };

/**
 * Route tabs as adjoining outline pills (navigation, not ARIA tabs: each is a link with aria-current).
 * The strip scrolls sideways on narrow screens and keeps the active tab in view.
 */
export function LinkTabs({ items, label, className }: { items: LinkTab[]; label: string; className?: string }) {
  const activeKey = items.find((i) => i.active)?.key ?? null;
  const scroller = useRef<HTMLElement>(null);

  useEffect(() => {
    const s = scroller.current;
    const el = s?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!s || !el) return;
    const l = el.getBoundingClientRect().left - s.getBoundingClientRect().left + s.scrollLeft;
    const r = l + el.offsetWidth;
    if (l < s.scrollLeft || r > s.scrollLeft + s.clientWidth) s.scrollTo({ left: Math.max(0, l - 24) });
  }, [activeKey]);

  return (
    <nav ref={scroller} aria-label={label} className={cn("-my-1 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      <ul className="flex min-w-max">
        {items.map((t) => (
          <li key={t.key} className="-ml-px first:ml-0">
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              className={cn(
                "relative inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[13px] font-medium transition-colors duration-150 max-md:h-11 focus-visible:z-10",
                t.active ? "z-[1] border-studio-cyan bg-studio-cyan text-studio-bg" : "border-studio-metal text-studio-text hover:z-[1] hover:border-studio-text hover:bg-studio-panel",
              )}
            >
              {t.label}
              {t.count != null && <span className={cn("tabular-nums", t.active ? "opacity-75" : "text-studio-mute")}>{t.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
