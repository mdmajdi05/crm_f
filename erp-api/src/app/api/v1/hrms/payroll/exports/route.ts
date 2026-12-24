import type { HrExportFormat } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createExport, listExports } from "@/modules/hrms/payroll";
import { createExportRules, exportListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    format?: HrExportFormat;
    q?: string;
    page?: number;
    limit?: number;
  }>(req, exportListRules);
  const result = await listExports(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createExport>[1]>(req, createExportRules);
  return json(await createExport(actor, input), { status: 201 });
});
