import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deactivateDesignation, updateDesignation } from "@/modules/hrms/org";
import { employeeIdRules, updateDesignationRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    title?: string;
    level?: string | null;
    departmentId?: string | null;
    isActive?: boolean;
  }>(req, updateDesignationRules, params);
  return json(await updateDesignation(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, employeeIdRules, params);
  return json(await deactivateDesignation(actor, params.id));
});
