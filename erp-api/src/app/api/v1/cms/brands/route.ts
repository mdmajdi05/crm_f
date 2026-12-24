import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { type BrandInput, createBrand, listBrands } from "@/modules/cms/brands";
import { brandCreateRules, brandListRules } from "@/modules/cms/validators";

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
  }>(req, brandListRules);

  const result = await listBrands(actor, params);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<BrandInput>(req, brandCreateRules);
  return json(await createBrand(actor, input), { status: 201 });
});
