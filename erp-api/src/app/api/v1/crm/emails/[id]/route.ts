import type { Department, EmailCategory, LeadStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getEmail, updateEmail } from "@/modules/crm/emails";
import { emailIdRules, updateEmailRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, emailIdRules, params);
  return json(await getEmail(actor, params.id));
});

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    category?: EmailCategory;
    department?: Department;
    leadStatus?: LeadStatus | null;
  }>(req, updateEmailRules, params);

  return json(await updateEmail(actor, params.id, input));
});
