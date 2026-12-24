import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createDepartment, listDepartments } from "@/modules/hrms/org";
import { createDepartmentRules, orgListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{ includeInactive?: boolean }>(req, orgListRules);
  return json(await listDepartments(actor, Boolean(filters.includeInactive)));
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{
    name: string;
    code: string;
    description?: string | null;
    headEmployeeId?: string | null;
  }>(req, createDepartmentRules);
  return json(await createDepartment(actor, input), { status: 201 });
});
