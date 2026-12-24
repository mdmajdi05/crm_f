import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createExportTemplate, listExportTemplates } from "@/modules/hrms/payroll";
import { createExportTemplateRules, exportTemplateListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{ includeInactive?: boolean }>(req, exportTemplateListRules);
  return json(await listExportTemplates(actor, Boolean(filters.includeInactive)));
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createExportTemplate>[1]>(
    req,
    createExportTemplateRules,
  );
  return json(await createExportTemplate(actor, input), { status: 201 });
});
