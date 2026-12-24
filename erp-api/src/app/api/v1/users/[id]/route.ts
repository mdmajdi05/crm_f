import type { UserStatus } from "@/generated/prisma/enums";
import { auditRequest } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getUser, updateUser } from "@/modules/users/service";
import { updateUserRules, userIdRules } from "@/modules/users/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, userIdRules, params);
  return json(await getUser(actor, params.id));
});

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{ name?: string; status?: UserStatus }>(
    req,
    updateUserRules,
    params,
  );

  const updated = await updateUser(actor, params.id, input);

  await auditRequest(req, {
    actorId: actor.id,
    action: "user.update_request",
    entity: "User",
    entityId: params.id,
  });

  return json(updated);
});
