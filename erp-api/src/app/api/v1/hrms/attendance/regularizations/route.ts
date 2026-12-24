import type { HrRegularizationStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createRegularization, listRegularizations } from "@/modules/hrms/attendance";
import { createRegularizationRules, regularizationListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{
    status?: HrRegularizationStatus;
    employeeId?: string;
    date?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }>(req, regularizationListRules);
  const result = await listRegularizations(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof createRegularization>[1]>(
    req,
    createRegularizationRules,
  );
  return json(await createRegularization(actor, input), { status: 201 });
});
