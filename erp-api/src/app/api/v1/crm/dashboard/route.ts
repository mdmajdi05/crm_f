import type { Department } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getDashboard } from "@/modules/crm/dashboard";
import { dashboardRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    websiteId?: string;
    department?: Department;
    from?: string;
    to?: string;
  }>(req, dashboardRules);

  return json(await getDashboard(actor, filters));
});
