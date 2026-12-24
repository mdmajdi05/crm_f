import { currentSessionFamily, getSessionUser, listSessions } from "@/lib/auth";
import { json, route } from "@/lib/handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const user = await getSessionUser(req);
  return json(await listSessions(user.id, currentSessionFamily(req)));
});
