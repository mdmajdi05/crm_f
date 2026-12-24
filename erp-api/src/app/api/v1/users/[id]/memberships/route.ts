import type { ModuleName, Role } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { type MembershipInput, setMemberships } from "@/modules/users/service";
import { updateMembershipsRules } from "@/modules/users/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const PUT = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{ memberships: { module: ModuleName; role: Role }[] }>(
    req,
    updateMembershipsRules,
    params,
  );

  const memberships: MembershipInput[] = input.memberships;
  return json(await setMemberships(actor, params.id, memberships));
});
