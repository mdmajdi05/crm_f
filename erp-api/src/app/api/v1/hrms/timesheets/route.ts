import type { HrTimesheetStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createTimesheet, listTimesheets } from "@/modules/hrms/timesheets";
import { createTimesheetRules, timesheetListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    status?: HrTimesheetStatus;
    employeeId?: string;
    from?: string;
    to?: string;
    weekStart?: string;
    page?: number;
    limit?: number;
  }>(req, timesheetListRules);
  const result = await listTimesheets(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createTimesheet>[1]>(req, createTimesheetRules);
  return json(await createTimesheet(actor, input), { status: 201 });
});
