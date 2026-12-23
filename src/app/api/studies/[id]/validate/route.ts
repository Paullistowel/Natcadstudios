import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { handle } from "@/lib/http";
import { requireStudy } from "@/lib/models/access";
import { validateStoredStudy } from "@/lib/simulation/submit";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/studies/[id]/validate — the same server-side checks Submit runs, without queueing. */
export const POST = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireUser();
  const { study } = await requireStudy(user, id, "edit");
  const { issues } = await validateStoredStudy(study);
  return NextResponse.json({ issues, ok: !issues.some((i) => i.level === "error") });
});
