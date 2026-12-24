import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { removeTeamMember } from "@/modules/crm/teams";
import { teamMemberRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string; userId: string };

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, teamMemberRules, params);

  return json(await removeTeamMember(actor, params.id, params.userId));
});
