import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deactivateTeam, getTeam, updateTeam } from "@/modules/crm/teams";
import { teamIdRules, updateTeamRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, teamIdRules, params);
  return json(await getTeam(actor, params.id));
});

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{ name?: string; leaderId?: string; isActive?: boolean }>(
    req,
    updateTeamRules,
    params,
  );

  return json(await updateTeam(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, teamIdRules, params);
  return json(await deactivateTeam(actor, params.id));
});
