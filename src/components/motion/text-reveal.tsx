"use client";

import { useRef } from "react";
import { EASE, gsap, SplitText, useGSAP, whenMotionOK } from "@/lib/motion";

type Props = {
  as?: "h1" | "h2" | "h3" | "p" | "span" | "div";
  children: React.ReactNode;
  className?: string;
  /** "lines" = masked line rise (headlines), "words" = staggered words, "chars" = characters (short labels only). */
  by?: "lines" | "words" | "chars";
  delay?: number;
  /** Start on scroll into view (default) or immediately on mount. */
  trigger?: "scroll" | "mount";
  id?: string;
};

/**
 * Masked text reveal using GSAP SplitText. Text is real, selectable and fully visible
 * without JS or with reduced motion (the split only happens when motion is allowed).
 */
export function TextReveal({ as: Tag = "div", children, className, by = "lines", delay = 0, trigger = "scroll", id }: Props) {
  const ref = useRef<HTMLElement>(null);
  useGSAP(
    () =>
      whenMotionOK(() => {
        const el = ref.current;
        if (!el) return;
        let split: SplitText | null = null;
        const run = () => {
          split = SplitText.create(el, { type: by === "lines" ? "lines" : by === "words" ? "words,lines" : "chars,words", mask: by === "chars" ? undefined : "lines", autoSplit: true, onSplit(self) {
            // Line masks clip descenders at tight display line-heights; give them a little room.
            (self.masks as HTMLElement[]).forEach((m) => {
              m.style.paddingBottom = "0.14em";
              m.style.marginBottom = "-0.14em";
            });
            const targets = by === "lines" ? self.lines : by === "words" ? self.words : self.chars;
            return gsap.from(targets, {
              yPercent: by === "chars" ? 60 : 110,
              autoAlpha: by === "chars" ? 0 : 1,
              duration: 1.05,
              ease: EASE.out,
              stagger: by === "lines" ? 0.08 : by === "words" ? 0.035 : 0.018,
              delay,
              scrollTrigger: trigger === "scroll" ? { trigger: el, start: "top 88%", once: true } : undefined,
            });
          } });
        };
        // Wait for webfonts so line breaks are measured with the final metrics.
        if (document.fonts?.status === "loaded") run();
        else document.fonts?.ready.then(run);
        return () => split?.revert();
      }),
    { scope: ref, dependencies: [by, delay, trigger] },
  );
  return (
    <Tag ref={ref as never} className={className} id={id}>
      {children}
    </Tag>
  );
}
