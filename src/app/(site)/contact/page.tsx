import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { still, STILLS } from "@/content/film";
import { SITE } from "@/content/site";

export const metadata = { title: "Contact", description: `Start a project with ${SITE.name}, check an enquiry or sign in to your workspace.` };

const ROUTES = [
  { t: "Start a project", d: "Tell us what you need and attach drawings, CAD files or documents. It takes around ten minutes.", href: "/commission", a: "Open the brief" },
  { t: "Check an enquiry", d: "Enter your reference and email address to see where your enquiry stands.", href: "/commission/status", a: "Check status" },
  { t: "Existing clients", d: "Review models, send messages and download released files.", href: "/login", a: "Sign in" },
];

export default function ContactPage() {
  const { email, phone, address } = SITE.contact;
  const direct = [email && ["Email", email, `mailto:${email}`], phone && ["Phone", phone, `tel:${phone.replace(/[^+\d]/g, "")}`], address && ["Address", address, ""]].filter(Boolean) as [string, string, string][];
  return (
    <div className="bg-white text-ink">
      <div className="mx-auto grid max-w-[1720px] gap-x-[6vw] gap-y-12 px-5 pb-24 pt-14 sm:px-8 lg:grid-cols-12 lg:px-10 lg:pb-36 lg:pt-[calc(var(--header-h)+6vw)]">
        <div className="lg:col-span-7">
          <h1 className="text-[clamp(2.7rem,5.9vw,7rem)] font-medium leading-[0.98] tracking-[-0.045em]">Talk to an engineer</h1>
          <p className="mt-7 max-w-[46ch] text-[clamp(1.06rem,1.25vw,1.35rem)] leading-[1.5] text-ink-2">Every enquiry is read by a person who could work on it. We reply with questions or a proposal, never an automatic quote.</p>
          <ul className="mt-12 lg:mt-20">
            {ROUTES.map((r) => (
              <li key={r.href} className="border-t border-ink/20 last:border-b">
                <Link href={r.href} className="group grid items-baseline gap-x-8 gap-y-2 py-7 sm:grid-cols-[14rem_1fr_auto]">
                  <span className="text-[22px] font-medium tracking-[-0.03em]">{r.t}</span>
                  <span className="max-w-[44ch] text-[16px] leading-[1.55] text-ink-2">{r.d}</span>
                  <span className="inline-flex items-center gap-2 text-[16px] font-medium text-[var(--cta)]">{r.a}<ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden /></span>
                </Link>
              </li>
            ))}
          </ul>
          {direct.length > 0 && <dl className="mt-12 grid gap-6 sm:grid-cols-3">{direct.map(([k, v, h]) => <div key={k}><dt className="text-[15px] text-mist">{k}</dt><dd className="mt-1 text-[17px]">{h ? <a href={h} className="underline-offset-[5px] hover:underline">{v}</a> : v}</dd></div>)}</dl>}
        </div>
        <div className="relative min-h-[320px] overflow-hidden rounded-[8px] bg-[#1a1d21] lg:col-span-5"><Image src={still("reel-rotor")} alt={STILLS["reel-rotor"]} fill priority sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" /></div>
      </div>
    </div>
  );
}
