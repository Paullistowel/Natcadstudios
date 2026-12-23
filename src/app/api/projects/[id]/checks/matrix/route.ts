import { cuidParam, ok, projectApi, route } from "@/lib/workspace/guards";
import { loadTraceability } from "@/lib/workspace/project-data";

/** Requirements × evidence traceability matrix (filtered to what the viewer may see). */
export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const { access } = await projectApi(id);
  return ok({ matrix: await loadTraceability(access) });
});
