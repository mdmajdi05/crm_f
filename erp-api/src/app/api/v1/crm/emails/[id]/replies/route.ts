import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { replyToEmail } from "@/modules/crm/emails";
import { replyRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{ body: string }>(req, replyRules, params);

  return json(await replyToEmail(actor, params.id, input.body), { status: 201 });
});
