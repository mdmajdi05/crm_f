import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createProduct, listAllProducts, type ResourceListParams } from "@/modules/cms/resources";
import { productCollectionRules, productGlobalCreateRules } from "@/modules/cms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const params = await validate<ResourceListParams>(req, productCollectionRules);
  const result = await listAllProducts(actor, params);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Record<string, unknown>>(req, productGlobalCreateRules);
  return json(await createProduct(actor, input), { status: 201 });
});
