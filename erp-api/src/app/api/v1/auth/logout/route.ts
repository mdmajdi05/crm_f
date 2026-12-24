import { auditRequest } from "@/lib/audit";
import { clearSessionCookies, getSessionUser, REFRESH_COOKIE, revokeSession } from "@/lib/auth";
import { json, route } from "@/lib/handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const user = await getSessionUser(req);
  await revokeSession(req.cookies.get(REFRESH_COOKIE)?.value);

  const response = json({ ok: true });
  clearSessionCookies(response);

  await auditRequest(req, {
    actorId: user.id,
    action: "auth.logout",
    entity: "User",
    entityId: user.id,
  });

  return response;
});
