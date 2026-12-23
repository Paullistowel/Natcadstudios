import Link from "next/link";
import { LogoMark } from "@/components/ui/logo";

const LINKS = [
  [{ href: "/services", label: "Services" }, { href: "/industries", label: "Industries" }, { href: "/work", label: "Work" }],
  [{ href: "/studio", label: "Studio" }, { href: "/process", label: "Process" }, { href: "/about", label: "About" }],
  [{ href: "/commission", label: "Commission a project" }, { href: "/commission/status", label: "Enquiry status" }, { href: "/login", label: "Client sign in" }],
];

/** Closing plate. The wordmark stands on the bottom edge and is cut through its lower quarter. */
export function SiteFooter() {
  return (
    <footer data-header-theme="dark" className="theme-night relative overflow-hidden pl-[var(--rail)]">
      <div className="px-5 pt-14 sm:px-8 lg:px-[clamp(20px,2.4vw,44px)] lg:pt-20">
        <div className="grid gap-x-10 gap-y-12 lg:grid-cols-12">
        <p className="max-w-[34ch] text-[17px] leading-[1.5] text-night-text lg:col-span-4">Natcadstudios is a CAD and 3D modelling studio for manufacturers and engineering teams.</p>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 text-[16px] text-white sm:grid-cols-3 lg:col-span-8">
          {LINKS.map((c, i) => (
            <ul key={i}>{c.map((l) => <li key={l.href}><Link href={l.href} className="flex min-h-11 items-center underline-offset-[5px] hover:underline">{l.label}</Link></li>)}</ul>
          ))}
        </nav>
        </div>
        <div className="mt-14 flex flex-wrap justify-between gap-x-10 gap-y-2 border-t border-night-line pt-5 text-[13px] text-night-mute lg:mt-20">
          <p>Simulation supports engineering judgement. It isn&apos;t safety certification.</p>
          <p className="flex gap-6"><Link href="/privacy" className="text-white underline-offset-[5px] hover:underline">Privacy</Link><span>© {new Date().getFullYear()} Natcadstudios</span></p>
        </div>
      </div>
      <p aria-hidden className="mt-10 flex h-[calc(18.5vw+var(--bar))] select-none items-start gap-[2.2vw] overflow-hidden whitespace-nowrap px-5 text-[27vw] font-medium leading-[0.86] tracking-[-0.065em] text-white sm:px-8 lg:mt-14 lg:h-[17.6vw] lg:px-[clamp(20px,2.4vw,44px)] lg:text-[25.8vw]">
        <LogoMark className="mt-[3.9vw] size-[18.6vw] shrink-0 lg:mt-[3.8vw] lg:size-[17.8vw]" />
        natcad
      </p>
    </footer>
  );
}
