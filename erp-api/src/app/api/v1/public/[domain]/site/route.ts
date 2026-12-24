import { json, route } from "@/lib/handler";
import { getPublicSite } from "@/modules/public/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { domain: string };

export const GET = route<Params>(async (_req, ctx) => {
  const params = await ctx.params;
  return json(await getPublicSite(params.domain));
});
