import { auditRequest } from "@/lib/audit";
import { login, setSessionCookies } from "@/lib/auth";
import { getClientIp, json, route } from "@/lib/handler";
import { rateLimitLogin } from "@/lib/rateLimit";
import { validate } from "@/lib/validate";
import { serializeMe } from "@/modules/auth/serializer";
import { loginRules } from "@/modules/auth/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const input = await validate<{ email: string; password: string }>(req, loginRules);
  await rateLimitLogin(getClientIp(req), input.email);

  const { user, tokens } = await login(input.email, input.password);
  const response = json(serializeMe(user));
  setSessionCookies(response, tokens);

  await auditRequest(req, {
    actorId: user.id,
    action: "auth.login",
    entity: "User",
    entityId: user.id,
  });

  return response;
});
