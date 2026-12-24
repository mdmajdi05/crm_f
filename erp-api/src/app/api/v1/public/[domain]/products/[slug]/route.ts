import { json, route } from "@/lib/handler";
import { getPublicProduct } from "@/modules/public/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { domain: string; slug: string };

export const GET = route<Params>(async (_req, ctx) => {
  const params = await ctx.params;
  return json(await getPublicProduct(params.domain, params.slug));
});
