import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createDesignation, listDesignations } from "@/modules/hrms/org";
import { createDesignationRules, orgListRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{ includeInactive?: boolean }>(req, orgListRules);
  return json(await listDesignations(actor, Boolean(filters.includeInactive)));
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{
    title: string;
    level?: string | null;
    departmentId?: string | null;
  }>(req, createDesignationRules);
  return json(await createDesignation(actor, input), { status: 201 });
});
