import { getSessionUser } from "@/lib/auth";
import { paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { listBalances } from "@/modules/hrms/leave";
import { leaveBalanceRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    employeeId?: string;
    leaveTypeId?: string;
    year?: number;
    page?: number;
    limit?: number;
  }>(req, leaveBalanceRules);
  const result = await listBalances(actor, filters);
  return paged(result.items, result.meta);
});
