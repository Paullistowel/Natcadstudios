import { findModel, type ShowcaseModel } from "@/content/models";

/** Published projects about the complete aircraft; they are illustrated with the design film as well as renders. */
export const isHelicopter = (slug: string) => /helicopter/.test(slug);

/** The registry render that shows a project, found by its linked library model or by its own slug. Null for demo parts. */
export function projectModel(slug: string, modelSlug?: string | null): ShowcaseModel | null {
  return (modelSlug && findModel(modelSlug)) || findModel(slug) || null;
}
