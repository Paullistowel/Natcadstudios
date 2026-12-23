import type { Testimonial } from "@/components/ui/animated-testimonials";
import { SCREENS, SHOT, still } from "@/content/film";

/**
 * Client testimonials. Add only real quotes, from real people, with their written permission to publish their
 * name, role and photo. While this list is empty the landing page shows PROJECT_NOTES instead.
 */
export const TESTIMONIALS: Testimonial[] = [];

/** Notes from our own engineers on our own projects, attributed to the studio, never to a client. */
export const PROJECT_NOTES: Testimonial[] = [
  { name: "Chimera", designation: "Aerospace · Studio project", href: "/work/chimera-helicopter", src: still(SHOT.chimera.poster, 960), alt: SHOT.chimera.alt,
    quote: "Every part of the aircraft is modelled, from the airframe down to the teeth in the main gearbox, so the film can take it apart without hiding anything." },
  { name: "Prosthetic leg", designation: "Medical devices · Studio project", href: "/work/prosthetic-leg", src: still(SHOT.prosthesis.poster, 960), alt: SHOT.prosthesis.alt,
    quote: "A below-knee prosthesis with a carbon foot and a sprung ankle, built as one assembly so each part can be reviewed on its own." },
  { name: "Handheld device", designation: "Electronics · Studio project", href: "/work/handheld-device", src: still(SHOT.device.poster, 960), alt: SHOT.device.alt,
    quote: "The case, the sensor tip and the circuit board were developed together, so the enclosure is shaped around the parts it carries." },
  { name: "Turbofan pod", designation: "Propulsion · Studio project", href: "/work/turbofan-propulsion-pod", src: still(SHOT.pod.poster, 960), alt: SHOT.pod.alt,
    quote: "An engine, nacelle and mount, shown through a transparent case so the inside of the assembly stays readable." },
  { name: "Natcad platform", designation: "Software · Studio project", href: "/work/natcad-platform", src: SCREENS.results.src, alt: SCREENS.results.alt,
    quote: "Our own web platform: clients open their models in the browser and see each result with the inputs and model revision that produced it." },
];
