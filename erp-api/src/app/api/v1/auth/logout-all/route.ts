import { auditRequest } from "@/lib/audit";
import { clearSessionCookies, getSessionUser, revokeAllSessions } from "@/lib/auth";
import { json, route } from "@/lib/handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const user = await getSessionUser(req);
  await revokeAllSessions(user.id);

  const response = json({ ok: true });
  clearSessionCookies(response);

  await auditRequest(req, {
    actorId: user.id,
    action: "auth.logout_all",
    entity: "User",
    entityId: user.id,
  });

  return response;
});
