import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createShift, listShifts } from "@/modules/hrms/attendance";
import { createShiftRules, shiftListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{ includeInactive?: boolean }>(req, shiftListRules);
  return json(await listShifts(actor, Boolean(filters.includeInactive)));
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createShift>[1]>(req, createShiftRules);
  return json(await createShift(actor, input), { status: 201 });
});
