"use client";

import { useEffect } from "react";

type Ref = React.RefObject<HTMLElement | null>;

/**
 * Sets `data-dark` on each control while its centre is over a `data-header-theme="dark"` section. Nested
 * `data-header-theme="light"` elements override their parent (later in DOM order wins).
 */
export function useOnDark(controls: Ref[], key: string) {
  useEffect(() => {
    let marks: HTMLElement[] = [];
    let raf = 0;
    const run = () => {
      raf = 0;
      for (const { current: el } of controls) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (!r.height) continue;
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const over = marks.filter((m) => { const b = m.getBoundingClientRect(); return b.left <= x && b.right >= x && b.top <= y && b.bottom >= y; }).at(-1);
        el.toggleAttribute("data-dark", over?.dataset.headerTheme === "dark");
      }
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(run); };
    const scan = () => { marks = [...document.querySelectorAll<HTMLElement>("[data-header-theme]")]; queue(); };
    scan();
    let t: ReturnType<typeof setTimeout> | undefined;
    const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 120); });
    const main = document.getElementById("main");
    if (main) mo.observe(main, { childList: true, subtree: true });
    const ro = new ResizeObserver(queue);
    ro.observe(document.body);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      mo.disconnect();
      ro.disconnect();
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
    // `controls` is a constant list of refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
