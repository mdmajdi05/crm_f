import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deleteChecklistItem, updateChecklistItem } from "@/modules/hrms/employees";
import { checklistParamsRules, updateChecklistItemRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string; itemId: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    done?: boolean;
    title?: string;
    dueDate?: string | null;
  }>(req, updateChecklistItemRules, params);
  return json(await updateChecklistItem(actor, params.id, params.itemId, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, checklistParamsRules, params);
  return json(await deleteChecklistItem(actor, params.id, params.itemId));
});
