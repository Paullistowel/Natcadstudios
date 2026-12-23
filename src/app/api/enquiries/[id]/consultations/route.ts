import { z } from "zod";
import { cuidParam, ok, parseBody, requireRoleApi, route, zf } from "@/lib/workspace/guards";
import { scheduleConsultation } from "@/lib/workspace/enquiries";

const schema = z.object({
  scheduledAt: zf.date(),
  durationMin: z.preprocess((v) => (v === "" || v === undefined ? 45 : Number(v)), z.number().int().min(10).max(480)),
  mode: z.enum(["VIDEO", "PHONE", "ON_SITE"]),
  location: zf.optStr(500),
  agenda: zf.optStr(5000),
});

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = cuidParam((await ctx.params).id);
  const user = await requireRoleApi(["ADMIN", "ENGINEER"]);
  const data = await parseBody(req, schema);
  if (!data.scheduledAt) return Response.json({ error: "Choose a date and time", details: [{ path: "scheduledAt", message: "Required" }] }, { status: 400 });
  const c = await scheduleConsultation(user, id, { ...data, scheduledAt: data.scheduledAt, location: data.location ?? null, agenda: data.agenda ?? null });
  return ok({ id: c.id, notice: "Consultation scheduled; the client has been notified." }, 201);
});
