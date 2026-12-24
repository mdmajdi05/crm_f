import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { hrSummary } from "@/modules/hrms/payroll";
import { leaveRequestListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{ from?: string; to?: string }>(req, leaveRequestListRules);
  return json(await hrSummary(actor, filters));
});
