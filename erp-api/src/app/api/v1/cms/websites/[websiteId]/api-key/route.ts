import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { websiteIdRules } from "@/modules/cms/validators";
import { rotateApiKey } from "@/modules/cms/websites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { websiteId: string };

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, websiteIdRules, params);
  return json(await rotateApiKey(actor, params.websiteId), { status: 201 });
});
