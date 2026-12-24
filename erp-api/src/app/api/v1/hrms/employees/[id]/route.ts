import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deleteEmployee, getEmployee, updateEmployee } from "@/modules/hrms/employees";
import { employeeIdRules, updateEmployeeRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, employeeIdRules, params);
  return json(await getEmployee(actor, params.id));
});

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<Parameters<typeof updateEmployee>[2]>(
    req,
    updateEmployeeRules,
    params,
  );
  return json(await updateEmployee(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, employeeIdRules, params);
  return json(await deleteEmployee(actor, params.id));
});
