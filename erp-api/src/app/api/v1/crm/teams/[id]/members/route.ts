import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { addTeamMembers } from "@/modules/crm/teams";
import { addTeamMembersRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{ userIds: string[] }>(req, addTeamMembersRules, params);

  return json(await addTeamMembers(actor, params.id, input.userIds));
});
