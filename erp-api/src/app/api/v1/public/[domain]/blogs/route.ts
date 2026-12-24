import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { listPublicBlogs } from "@/modules/public/service";
import { publicBlogListRules } from "@/modules/public/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { domain: string };

export const GET = route<Params>(async (req, ctx) => {
  const params = await ctx.params;
  const query = await validate<{ page?: number; limit?: number; q?: string }>(
    req,
    publicBlogListRules,
  );

  const result = await listPublicBlogs(params.domain, query);
  return json(result.items, { meta: result.meta });
});
