import { z } from "zod";
import { cuidParam, ok, parseBody, requireRoleApi, route, zf } from "@/lib/workspace/guards";
import { convertEnquiry } from "@/lib/workspace/enquiries";

const schema = z.object({
  leadId: zf.id(),
  engineerIds: zf.ids(),
  name: zf.optStr(200),
  startDate: zf.date(),
  dueDate: zf.date(),
});

/** Convert an APPROVED enquiry with an ACCEPTED quotation into a project. ADMIN only. */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const user = await requireRoleApi(["ADMIN", "ENGINEER"]);
  const input = await parseBody(req, schema);
  const r = await convertEnquiry(user, id, { leadId: input.leadId, engineerIds: input.engineerIds, name: input.name, startDate: input.startDate, dueDate: input.dueDate });
  return ok(
    {
      projectId: r.project.id,
      code: r.project.code,
      inviteUrl: r.inviteUrl,
      clientCreated: r.clientCreated,
      email: r.email,
      notice: `Project ${r.project.code} created.${r.inviteUrl ? `\nClient activation link (email ${r.email === "SENT" ? "sent" : "NOT delivered — share it manually"}):\n${r.inviteUrl}` : " The client already has an active account."}`,
    },
    201,
  );
});
