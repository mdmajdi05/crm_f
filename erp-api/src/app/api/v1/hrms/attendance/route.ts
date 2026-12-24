import type { HrAttendanceSource, HrAttendanceStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createAttendance, listAttendance } from "@/modules/hrms/attendance";
import { attendanceListRules, createAttendanceRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    status?: HrAttendanceStatus;
    source?: HrAttendanceSource;
    employeeId?: string;
    date?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }>(req, attendanceListRules);
  const result = await listAttendance(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createAttendance>[1]>(req, createAttendanceRules);
  return json(await createAttendance(actor, input), { status: 201 });
});
