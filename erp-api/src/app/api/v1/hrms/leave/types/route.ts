import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createLeaveType, listLeaveTypes } from "@/modules/hrms/leave";
import { leaveTypeRules, orgListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{ includeInactive?: boolean }>(req, orgListRules);
  return json(await listLeaveTypes(actor, Boolean(filters.includeInactive)));
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createLeaveType>[1]>(req, leaveTypeRules);
  return json(await createLeaveType(actor, input), { status: 201 });
});
