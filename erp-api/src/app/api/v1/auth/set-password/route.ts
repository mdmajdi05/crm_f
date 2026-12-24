import { auditRequest } from "@/lib/audit";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { setPasswordWithToken } from "@/modules/auth/service";
import { setPasswordRules } from "@/modules/auth/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const input = await validate<{ setupToken: string; password: string }>(req, setPasswordRules);
  const result = await setPasswordWithToken(input.setupToken, input.password);

  await auditRequest(req, {
    actorId: result.userId,
    action: "auth.set_password",
    entity: "User",
    entityId: result.userId,
    meta: { purpose: result.purpose },
  });

  return json({ ok: true, purpose: result.purpose });
});
