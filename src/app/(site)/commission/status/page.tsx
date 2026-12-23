import { Still } from "@/components/brand/film-loop";
import { Hero, Scene } from "@/components/site/inner/scene";
import { StatusLookup } from "@/components/site/commission/status-lookup";
import { REFERENCE_RE } from "@/components/site/commission/schema";

export const metadata = { title: "Enquiry status", robots: { index: false } };

export default async function StatusPage({ searchParams }: { searchParams: Promise<{ ref?: string | string[] }> }) {
  const raw = (await searchParams).ref;
  const ref = typeof raw === "string" && REFERENCE_RE.test(raw) ? raw : "";
  return (
    <Scene className="[--glass-fill:rgb(10_18_26/0.72)]" backdrop={<><Still id="exploded-close" priority /><div className="absolute inset-0 bg-night/35" /></>}>
      <Hero layout="base">
        <h1 className="max-w-[7ch] text-[clamp(3.6rem,10vw,12rem)] font-medium leading-[0.82] tracking-[-0.068em] text-white">Enquiry status</h1>
        <StatusLookup initialRef={ref} />
      </Hero>
    </Scene>
  );
}
