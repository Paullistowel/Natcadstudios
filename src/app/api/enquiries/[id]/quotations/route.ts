import { cuidParam, ok, parseBody, requireRoleApi, route } from "@/lib/workspace/guards";
import { createQuotation } from "@/lib/workspace/enquiries";
import { quotationSchema } from "@/lib/workspace/schemas";

/** Create a new quotation version (DRAFT). Staff only. */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const user = await requireRoleApi(["ADMIN", "ENGINEER"]);
  const q = await parseBody(req, quotationSchema);
  const created = await createQuotation(user, id, q);
  return ok({ id: created.id, version: created.version, notice: `Quotation v${created.version} saved as draft` }, 201);
});
