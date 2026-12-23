import Link from "next/link";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { FilmLoop } from "@/components/brand/film-loop";
import { Glass } from "@/components/brand/glass";
import { FILM } from "@/content/film";
import { Action } from "@/components/site/primitives";
import { Hero, Scene } from "@/components/site/inner/scene";

export const metadata = { title: "Page not found" };

const LINKS = [{ href: "/services", label: "Services" }, { href: "/industries", label: "Industries" }, { href: "/work", label: "Work" }, { href: "/commission/status", label: "Enquiry status" }];

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Scene className="[--glass-fill:rgb(10_18_26/0.7)]" backdrop={<><FilmLoop clip={FILM.tailFan} priority controls={false} /><div className="absolute inset-0 bg-night/35" /></>}>
          <Hero layout="base">
            <p aria-hidden className="text-[clamp(8rem,30vw,36rem)] font-medium leading-[0.74] tracking-[-0.08em] text-white">404</p>
            <Glass className="w-full max-w-[420px] p-6 lg:p-7">
              <h1 className="text-[clamp(1.9rem,2.9vw,3rem)] font-medium leading-[0.96] tracking-[-0.05em]">Page not found</h1>
              <p className="mt-3 text-[15px] leading-[1.45]">It may have moved, or it may not be public.</p>
              <ul className="mt-5">{LINKS.map((l) => <li key={l.href} className="border-t border-current/20"><Link href={l.href} className="flex min-h-11 items-center text-[16px] underline-offset-4 hover:underline">{l.label}</Link></li>)}</ul>
              <div className="mt-5"><Action href="/">Return to home</Action></div>
            </Glass>
          </Hero>
        </Scene>
      </main>
      <SiteFooter />
    </div>
  );
}
