import type { HrChecklistKind } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createChecklistItem, listChecklistItems } from "@/modules/hrms/employees";
import { createChecklistItemRules, employeeIdRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, employeeIdRules, params);
  return json(await listChecklistItems(actor, params.id));
});

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    kind: HrChecklistKind;
    title: string;
    dueDate?: string | null;
    sortOrder?: number;
  }>(req, createChecklistItemRules, params);
  return json(await createChecklistItem(actor, params.id, input), { status: 201 });
});
