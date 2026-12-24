import { param } from "express-validator";
import { auditRequest } from "@/lib/audit";
import {
  clearSessionCookies,
  currentSessionFamily,
  getSessionUser,
  revokeSessionFamily,
} from "@/lib/auth";
import { ApiError, json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { sessionId: string };

const sessionIdRules = [param("sessionId").isString().trim().isLength({ min: 1, max: 128 })];

export const DELETE = route<Params>(async (req, ctx) => {
  const user = await getSessionUser(req);
  const params = await validate<Params>(req, sessionIdRules, await ctx.params);
  const current = currentSessionFamily(req);
  const isCurrent = params.sessionId === current;

  const revoked = await revokeSessionFamily(user.id, params.sessionId);
  if (!revoked) throw new ApiError(404, "NOT_FOUND");

  const response = json({ ok: true, current: isCurrent });
  if (isCurrent) clearSessionCookies(response);

  await auditRequest(req, {
    actorId: user.id,
    action: "auth.session_revoke",
    entity: "RefreshToken",
    entityId: params.sessionId,
    meta: { current: isCurrent },
  });

  return response;
});
