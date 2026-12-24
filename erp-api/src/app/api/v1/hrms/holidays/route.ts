import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createHoliday, listHolidays } from "@/modules/hrms/leave";
import { createHolidayRules, holidayListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{ year?: number; location?: string }>(req, holidayListRules);
  return json(await listHolidays(actor, filters));
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{ name: string; date: string; location?: string }>(
    req,
    createHolidayRules,
  );
  return json(await createHoliday(actor, input), { status: 201 });
});
