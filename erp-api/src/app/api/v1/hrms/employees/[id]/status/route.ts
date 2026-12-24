import type { HrEmployeeStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { changeEmployeeStatus } from "@/modules/hrms/employees";
import { employeeStatusRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    status: HrEmployeeStatus;
    exitDate?: string | null;
    exitReason?: string | null;
  }>(req, employeeStatusRules, params);
  return json(await changeEmployeeStatus(actor, params.id, input));
});
