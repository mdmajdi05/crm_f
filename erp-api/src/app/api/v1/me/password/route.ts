import { auditRequest } from "@/lib/audit";
import { getSessionUser, setSessionCookies } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { changePassword } from "@/modules/users/profile";
import { changePasswordRules } from "@/modules/users/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = route(async (req) => {
  const user = await getSessionUser(req);
  const input = await validate<{ currentPassword: string; newPassword: string }>(
    req,
    changePasswordRules,
  );

  const tokens = await changePassword(user.id, input.currentPassword, input.newPassword);
  const response = json({ ok: true });
  setSessionCookies(response, tokens);

  await auditRequest(req, {
    actorId: user.id,
    action: "profile.password_changed",
    entity: "User",
    entityId: user.id,
  });

  return response;
});
