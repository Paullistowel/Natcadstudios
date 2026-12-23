import Link from "next/link";
import { cn } from "./cn";

/** Block monogram: an N cut from a chamfered plate, like a machined key. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-6 shrink-0", className)} fill="currentColor" aria-hidden>
      <path d="M6 2h9l4 4 12 15V6l4-4h7l4 4v36l-4 4h-9l-4-4L17 27v15l-4 4H6l-4-4V6z" />
    </svg>
  );
}

export function Logo({ href = "/", className, tone = "light" }: { href?: string; className?: string; tone?: "light" | "studio" }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2", tone === "light" ? "text-ink" : "text-studio-text", className)} aria-label="Natcadstudios home">
      <LogoMark />
      <span className="text-[19px] font-medium leading-none tracking-[-0.045em]">natcad</span>
    </Link>
  );
}
