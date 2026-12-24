import { auditRequest } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { resendInvite } from "@/modules/users/service";
import { userIdRules } from "@/modules/users/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, userIdRules, params);

  const result = await resendInvite(actor, params.id);

  await auditRequest(req, {
    actorId: actor.id,
    action: "user.resend_invite_request",
    entity: "User",
    entityId: params.id,
  });

  return json(result);
});
