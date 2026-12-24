import type { Department } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deleteTemplate, updateTemplate } from "@/modules/crm/templates";
import { templateIdRules, updateTemplateRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    name?: string;
    subject?: string;
    body?: string;
    department?: Department | null;
  }>(req, updateTemplateRules, params);

  return json(await updateTemplate(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, templateIdRules, params);
  return json(await deleteTemplate(actor, params.id));
});
