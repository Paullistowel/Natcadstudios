import type { SCREENS, StillId } from "@/content/film";

/** Which figure opens each service page. Every one is an owner render, a film still or a recorded solver field. */
export type ServiceFigure = { kind: "part"; slug: string } | { kind: "still"; id: StillId } | { kind: "field"; model: string } | { kind: "screen"; id: keyof typeof SCREENS };

const FIGURES: Record<string, ServiceFigure> = {
  "custom-software-engineering": { kind: "screen", id: "jobs" },
  "web-application-development": { kind: "screen", id: "studio" },
  "mobile-application-development": { kind: "screen", id: "mobile" },
  "enterprise-software-solutions": { kind: "screen", id: "library" },
  "api-development-integrations": { kind: "screen", id: "results" },
  "digital-product-engineering": { kind: "still", id: "reel-device" },
  "ui-ux-design": { kind: "screen", id: "results" },
  "digital-transformation": { kind: "screen", id: "library" },
  "technical-consulting": { kind: "still", id: "reel-bevel" },
  "engineering-visualisation": { kind: "still", id: "reel-pod" },
  "cad-modelling-mechanical-design": { kind: "part", slug: "swashplate-rotating-ring" },
  "product-design-development": { kind: "part", slug: "panel-push-button" },
  "assembly-modelling-exploded-views": { kind: "still", id: "exploded-wide" },
  "reverse-engineering": { kind: "part", slug: "input-bevel-gear-shaft" },
  "structural-fea": { kind: "field", model: "demo-l-bracket" },
  "modal-analysis": { kind: "field", model: "demo-drone-arm" },
  cfd: { kind: "part", slug: "engine-intake-duct" },
  "thermal-analysis": { kind: "field", model: "demo-heat-sink" },
  "motion-mechanism-simulation": { kind: "part", slug: "scissor-linkage-assembly" },
  "material-selection-analysis": { kind: "part", slug: "hp-turbine-disk" },
  "platform-solver-roadmap": { kind: "still", id: "outline-ignite" },
  "design-validation": { kind: "part", slug: "planet-carrier" },
  "geometry-integrity-interference-checks": { kind: "part", slug: "intermediate-gearbox" },
  "studio-model-inspection": { kind: "part", slug: "eo-ir-sensor-turret" },
  "prototype-testing-test-planning": { kind: "part", slug: "pod-mount-system" },
  "product-optimisation": { kind: "part", slug: "main-gearbox-case" },
  "technical-drawings-documentation": { kind: "still", id: "outline-close" },
  "engineering-reports-visualisation": { kind: "field", model: "demo-gripper-finger" },
  "robotics-automation": { kind: "part", slug: "harp-assembly" },
  "biomedical-device-modelling": { kind: "part", slug: "phototherapy-lamp-head" },
  "agricultural-equipment-smart-farming": { kind: "field", model: "demo-implement-mount" },
  "aerospace-aviation-support": { kind: "part", slug: "tail-rotor" },
};

/** Services added later through the admin area fall back to a figure for their group. */
const BY_GROUP: Record<string, ServiceFigure> = {
  DESIGN: { kind: "part", slug: "main-rotor-hub" },
  ANALYSIS: { kind: "part", slug: "hp-compressor-rotor" },
  VALIDATION: { kind: "part", slug: "planetary-ring-gear" },
  DOCUMENTATION: { kind: "still", id: "outline-front" },
  SOFTWARE: { kind: "screen", id: "studio" },
  DIGITAL: { kind: "still", id: "reel-planetary" },
};

/** Null when no owner imagery fits the service. */
export function serviceFigure(slug: string, group: string): ServiceFigure | null {
  return FIGURES[slug] ?? BY_GROUP[group] ?? null;
}
