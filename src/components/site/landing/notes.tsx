import { AnimatedTestimonials } from "@/components/ui/animated-testimonials";
import { PROJECT_NOTES, TESTIMONIALS } from "@/content/testimonials";
import { Eyebrow } from "./sections";
import { Reveal } from "./reveal";

/** 09 Testimonials. Real client quotes when there are any; until then, notes on the studio's own projects. */
export function Notes() {
  const real = TESTIMONIALS.length > 0;
  return (
    <section aria-labelledby="lp-notes" className="bg-[#f5f4f1]">
      <Reveal className="lp-wrap lp-sec">
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <Eyebrow n="09">{real ? "Clients" : "From the studio"}</Eyebrow>
            <h2 id="lp-notes" data-in className="lp-h2 mt-6 max-w-[18ch]">{real ? "What our clients say" : "Notes from the workbench"}</h2>
          </div>
          <p data-in className="lp-lead max-w-[40ch] text-ink-2 lg:col-span-5">
            {real ? "In their own words, published with their permission." : "What each of our own projects set out to do, in a sentence."}
          </p>
        </div>
        <div data-in className="mt-14 lg:mt-20">
          <AnimatedTestimonials testimonials={real ? TESTIMONIALS : PROJECT_NOTES} autoplay />
        </div>
      </Reveal>
    </section>
  );
}
