import type { HrEmployeeStatus, HrEmploymentType } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createEmployee, listEmployees } from "@/modules/hrms/employees";
import { createEmployeeRules, employeeListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    status?: HrEmployeeStatus;
    departmentId?: string;
    designationId?: string;
    managerId?: string;
    employmentType?: HrEmploymentType;
    q?: string;
    sort?: string;
    order?: "asc" | "desc";
    page?: number;
    limit?: number;
  }>(req, employeeListRules);
  const result = await listEmployees(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createEmployee>[1]>(req, createEmployeeRules);
  return json(await createEmployee(actor, input), { status: 201 });
});
