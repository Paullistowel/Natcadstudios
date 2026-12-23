import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/http";
import { cuidParam, ok, parseBody, projectApi, route, zf } from "@/lib/workspace/guards";
import { messagesWhere } from "@/lib/workspace/visibility";

type Ctx = { params: Promise<{ id: string }> };

/** Project thread. Internal (team-only) messages are filtered out for clients on the server. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { access } = await projectApi(id);
  const messages = await db.message.findMany({
    where: messagesWhere(access),
    orderBy: { createdAt: "asc" },
    take: 500,
    select: { id: true, body: true, internal: true, createdAt: true, author: { select: { id: true, name: true, role: true } } },
  });
  return ok({ messages });
});

const schema = z.object({ body: zf.str(10000), internal: zf.bool() });

export const POST = route(async (req: Request, ctx: Ctx) => {
  const id = cuidParam((await ctx.params).id);
  const { user, access } = await projectApi(id);
  if (!access.canMessage) throw new HttpError(403, "Your project role is read-only.");
  const { body, internal } = await parseBody(req, schema);
  // Clients can never create internal messages, whatever the request says.
  const m = await db.message.create({ data: { projectId: id, authorId: user.id, body, internal: access.isTeam ? internal : false } });
  await audit({ actorId: user.id, action: "message.posted", entityType: "project", entityId: id, metadata: { messageId: m.id, internal: m.internal } });
  return ok({ id: m.id, notice: m.internal ? "Internal note posted (team only)" : "Message sent" }, 201);
});
