import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deactivateDepartment, updateDepartment } from "@/modules/hrms/org";
import { employeeIdRules, updateDepartmentRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    name?: string;
    code?: string;
    description?: string | null;
    headEmployeeId?: string | null;
    isActive?: boolean;
  }>(req, updateDepartmentRules, params);
  return json(await updateDepartment(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, employeeIdRules, params);
  return json(await deactivateDepartment(actor, params.id));
});
