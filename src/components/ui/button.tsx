import Link from "next/link";
import { forwardRef } from "react";
import { cn } from "./cn";

/**
 * Pills. On hover a second tone wipes up from the bottom edge.
 *
 * primary / action  oxblood: the one main action on a screen (`primary` on the site, `action` in the workspace)
 * studio            steel blue: saving and submitting inside the workspace
 * secondary, ghost, studio-ghost  everything else · danger · inverse (white, for film and `theme-night`)
 */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "studio" | "studio-ghost" | "inverse" | "action";
type Size = "sm" | "md" | "lg";

const base = [
  "relative isolate overflow-hidden inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium tracking-[-0.01em] whitespace-nowrap select-none",
  "transition-[color,background-color,border-color,transform,box-shadow] duration-300 ease-[var(--ease-out)]",
  "active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none",
  "focus-visible:outline-2 focus-visible:outline-offset-2",
  // Fill plate: parked below the button, slides up flat on hover.
  "before:content-[''] before:absolute before:-inset-px before:-z-10",
  "before:translate-y-[102%] before:transition-[translate] before:duration-[420ms] before:ease-[var(--ease-liquid)]",
  "hover:before:translate-y-0 focus-visible:before:translate-y-0",
].join(" ");

/** Workspace variants stay inside the 150–300 ms budget. */
const studioBase = "duration-200 before:duration-200";

const variants: Record<Variant, string> = {
  primary: "bg-[#8a1626] text-white before:bg-[#5f0d19] focus-visible:outline-current",
  secondary: "text-ink border border-ink before:bg-ink hover:text-white focus-visible:text-white focus-visible:outline-ink",
  ghost: "text-ink before:bg-pearl focus-visible:outline-ink",
  danger: "bg-[#b93a10] text-white before:bg-[#8a2a0a] focus-visible:outline-bad",
  inverse: "bg-white text-night border border-white before:bg-night hover:text-white focus-visible:text-white focus-visible:outline-white",
  studio: cn(studioBase, "bg-studio-cyan text-studio-panel before:bg-studio-text focus-visible:outline-studio-cyan"),
  action: cn(studioBase, "bg-[#8a1626] text-white before:bg-[#5f0d19] focus-visible:outline-studio-cyan"),
  "studio-ghost": cn(studioBase, "text-studio-text border border-studio-metal before:bg-studio-raised hover:border-studio-text focus-visible:outline-studio-cyan"),
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-[13px] max-md:h-11 max-md:px-5",
  md: "h-11 px-5 text-sm",
  lg: "h-13 px-7 text-[15px]",
};

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", className, ...props },
  ref,
) {
  return <button ref={ref} className={buttonClass(variant, size, className)} {...props} />;
});

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}: React.ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}
