import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createWebsiteRules, websiteListRules } from "@/modules/cms/validators";
import { createWebsite, listWebsites } from "@/modules/cms/websites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const params = await validate<{
    page?: number;
    limit?: number;
    q?: string;
    sort?: string;
    order?: "asc" | "desc";
  }>(req, websiteListRules);

  const result = await listWebsites(actor, params);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{ domain: string; title: string; metaDescription?: string }>(
    req,
    createWebsiteRules,
  );

  return json(await createWebsite(actor, input), { status: 201 });
});
