import { z } from "zod";
import { HttpError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { ok, requireSignedIn, route } from "@/lib/workspace/guards";
import { searchWorkspace } from "@/lib/workspace/search";

const query = z.string().trim().min(2, "Enter at least two characters").max(100);

/** GET /api/search?q= — projects, enquiries and models the signed-in user may open. */
export const GET = route(async (req: Request) => {
  const user = await requireSignedIn();
  const q = query.safeParse(new URL(req.url).searchParams.get("q") ?? "");
  if (!q.success) throw new HttpError(400, q.error.issues[0].message);
  if (!(await rateLimit(`search:${user.id}`, 120, 60))) throw new HttpError(429, "Too many searches. Wait a minute and try again.");
  return ok({ results: await searchWorkspace(user, q.data) });
});
