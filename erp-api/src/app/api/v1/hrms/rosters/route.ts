import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createRoster, listRosters } from "@/modules/hrms/attendance";
import { createRosterRules, rosterListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    employeeId?: string;
    shiftId?: string;
    date?: string;
    from?: string;
    to?: string;
    weekStart?: string;
    page?: number;
    limit?: number;
  }>(req, rosterListRules);
  const result = await listRosters(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createRoster>[1]>(req, createRosterRules);
  return json(await createRoster(actor, input), { status: 201 });
});
