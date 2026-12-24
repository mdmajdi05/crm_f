import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deleteExportTemplate, updateExportTemplate } from "@/modules/hrms/payroll";
import { employeeIdRules, updateExportTemplateRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<Parameters<typeof updateExportTemplate>[2]>(
    req,
    updateExportTemplateRules,
    params,
  );
  return json(await updateExportTemplate(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, employeeIdRules, params);
  return json(await deleteExportTemplate(actor, params.id));
});
