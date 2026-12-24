import type { HrLeaveRequestStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createLeaveRequest, listLeaveRequests } from "@/modules/hrms/leave";
import { createLeaveRequestRules, leaveRequestListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    status?: HrLeaveRequestStatus;
    employeeId?: string;
    leaveTypeId?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }>(req, leaveRequestListRules);
  const result = await listLeaveRequests(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createLeaveRequest>[1]>(
    req,
    createLeaveRequestRules,
  );
  return json(await createLeaveRequest(actor, input), { status: 201 });
});
