import type { EmailLabel } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { bulkLabel } from "@/modules/crm/emails";
import { bulkLabelRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{ ids: string[]; label: EmailLabel }>(req, bulkLabelRules);

  return json(await bulkLabel(actor, input.ids, input.label));
});
