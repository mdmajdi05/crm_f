import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getAttachmentDownload } from "@/modules/crm/emails";
import { attachmentRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string; attachmentId: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, attachmentRules, params);

  return json(await getAttachmentDownload(actor, params.id, params.attachmentId));
});
