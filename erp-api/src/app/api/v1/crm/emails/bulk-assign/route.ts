import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { bulkAssign } from "@/modules/crm/emails";
import { bulkAssignRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{
    ids: string[];
    teamId?: string | null;
    assigneeId?: string | null;
  }>(req, bulkAssignRules);

  return json(await bulkAssign(actor, input));
});
