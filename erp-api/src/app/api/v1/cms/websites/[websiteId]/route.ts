import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { updateWebsiteRules, websiteIdRules } from "@/modules/cms/validators";
import { deleteWebsite, getWebsite, updateWebsite } from "@/modules/cms/websites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { websiteId: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, websiteIdRules, params);
  return json(await getWebsite(actor, params.websiteId));
});

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    domain?: string;
    title?: string;
    metaDescription?: string | null;
    isActive?: boolean;
    logoUrl?: string | null;
    logoPublicId?: string | null;
  }>(req, updateWebsiteRules, params);

  return json(await updateWebsite(actor, params.websiteId, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, websiteIdRules, params);
  return json(await deleteWebsite(actor, params.websiteId));
});
