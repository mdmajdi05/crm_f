import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { updateTimesheet } from "@/modules/hrms/timesheets";
import { updateTimesheetRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<Parameters<typeof updateTimesheet>[2]>(
    req,
    updateTimesheetRules,
    params,
  );
  return json(await updateTimesheet(actor, params.id, input));
});
