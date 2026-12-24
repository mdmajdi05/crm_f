import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { listPublicProducts } from "@/modules/public/service";
import { publicProductListRules } from "@/modules/public/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { domain: string };

export const GET = route<Params>(async (req, ctx) => {
  const params = await ctx.params;
  const query = await validate<{
    page?: number;
    limit?: number;
    q?: string;
    categorySlug?: string;
    typeSlug?: string;
  }>(req, publicProductListRules);

  const result = await listPublicProducts(params.domain, query);
  return json(result.items, { meta: result.meta });
});
