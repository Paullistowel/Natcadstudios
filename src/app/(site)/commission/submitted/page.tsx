import { Still } from "@/components/brand/film-loop";
import { Glass } from "@/components/brand/glass";
import { Action } from "@/components/site/primitives";
import { Beat, Hero, Scene } from "@/components/site/inner/scene";
import { REFERENCE_RE } from "@/components/site/commission/schema";

export const metadata = { title: "Brief received", robots: { index: false } };

const NEXT = [
  { t: "Review", d: "An engineer checks feasibility and fit, and emails any questions." },
  { t: "Consultation", d: "We agree requirements, load cases and the evidence you need." },
  { t: "Quotation", d: "Scope, assumptions, exclusions and timeline in writing. Work starts only after you approve it and we confirm." },
];

export default async function SubmittedPage({ searchParams }: { searchParams: Promise<{ ref?: string | string[] }> }) {
  const raw = (await searchParams).ref;
  const ref = typeof raw === "string" && REFERENCE_RE.test(raw) ? raw : null;
  return (
    <Scene className="[--glass-fill:rgb(10_18_26/0.72)]" backdrop={<div className="absolute inset-0" style={{ transform: "scale(calc(1.02 + var(--p) * 0.14))" }}><Still id="hangar-wide" priority /><div className="absolute inset-0 bg-night/30" /></div>}>
      <Hero>
        <h1 className="max-w-[8ch] text-[clamp(3.4rem,9.4vw,11rem)] font-medium leading-[0.84] tracking-[-0.065em] text-white">Brief received</h1>
        <Glass className="w-full max-w-[720px] p-6 lg:p-8">
          {ref ? (
            <>
              <p className="text-[15px]">Enquiry reference</p>
              <p className="mt-2 select-all font-mono text-[clamp(1.55rem,4.2vw,3.6rem)] leading-none tracking-[-0.04em]">{ref}</p>
            </>
          ) : <p className="text-[16px]">Your enquiry reference is in the confirmation email we sent you.</p>}
          <p className="mt-6 border-t border-current/20 pt-4 text-[15px] leading-[1.5]"><strong className="font-semibold">Nothing is confirmed yet.</strong> No price, feasibility assessment or delivery date applies until we have reviewed your brief. If email is configured, a confirmation has been sent to you.</p>
          <div className="mt-6"><Action href={ref ? `/commission/status?ref=${ref}` : "/commission/status"}>Check status</Action></div>
        </Glass>
      </Hero>
      <Beat at="br" aria-labelledby="next">
        <Glass className="w-full max-w-[480px] p-6 lg:p-7">
          <h2 id="next" className="mb-4 text-[clamp(1.8rem,2.9vw,3rem)] font-medium leading-[0.96] tracking-[-0.05em]">What happens next</h2>
          <ol>{NEXT.map((n, i) => <li key={n.t} className="grid grid-cols-[1.75rem_1fr] border-t border-current/20 py-3"><span className="font-mono text-[13px] leading-[1.7]">{i + 1}</span><span><span className="block text-[17px] font-medium tracking-[-0.02em]">{n.t}</span><span className="mt-1 block text-[14px] leading-[1.45]">{n.d}</span></span></li>)}</ol>
        </Glass>
      </Beat>
    </Scene>
  );
}
