import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getPublicPage, listPublicPages } from "@/modules/public/service";
import { publicPageRules } from "@/modules/public/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { domain: string };

export const GET = route<Params>(async (req, ctx) => {
  const params = await ctx.params;
  const query = await validate<{ path?: string }>(req, publicPageRules);

  if (query.path) return json(await getPublicPage(params.domain, query.path));
  return json(await listPublicPages(params.domain));
});
