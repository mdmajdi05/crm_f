import type { Department } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createTemplate, listTemplates } from "@/modules/crm/templates";
import { createTemplateRules, templateListRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<{ department?: Department }>(req, templateListRules);
  return json(await listTemplates(actor, filters));
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{
    name: string;
    subject: string;
    body: string;
    department?: Department | null;
  }>(req, createTemplateRules);

  return json(await createTemplate(actor, input), { status: 201 });
});
