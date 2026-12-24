import "@/components/site/landing/landing.css";
import { model } from "@/content/models";
import { SITE } from "@/content/site";
import { getEvidence } from "@/components/site/landing/data";
import { Hero } from "@/components/site/landing/hero";
import { Closing, Engineering, Process, Why } from "@/components/site/landing/sections";
import { Notes } from "@/components/site/landing/notes";
import { Company } from "@/components/site/landing/company";
import { Projects } from "@/components/site/landing/projects";
import { Industries } from "@/components/site/landing/industries";
import { Services } from "@/components/site/landing/services";
import { GearboxViewer } from "@/components/site/landing/studio";

export const dynamic = "force-dynamic";
export const metadata = {
  title: { absolute: `${SITE.name}: 3D modelling, CAD and simulation` },
  description: SITE.description,
};

export default async function HomePage() {
  const evidence = await getEvidence();
  const gearbox = model("main-gearbox");
  return (
    <div className="lp">
      <Hero />
      <Company />
      <Services />
      <Engineering viewer={<GearboxViewer url={gearbox.draco} still={gearbox.renders.cut} />} evidence={evidence} />
      <Projects />
      <Industries />
      <Process />
      <Why />
      <Notes />
      <Closing />
    </div>
  );
}
