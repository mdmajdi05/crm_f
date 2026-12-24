import type { Department } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createTeam, listTeams } from "@/modules/crm/teams";
import { createTeamRules, teamListRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{ department?: Department }>(req, teamListRules);
  return json(await listTeams(actor, filters));
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{ name: string; department: Department; leaderId: string }>(
    req,
    createTeamRules,
  );

  return json(await createTeam(actor, input), { status: 201 });
});
