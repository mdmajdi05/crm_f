import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import {
  createCategory,
  listAllCategories,
  type ResourceListParams,
} from "@/modules/cms/resources";
import { categoryCollectionRules, categoryGlobalCreateRules } from "@/modules/cms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const params = await validate<ResourceListParams>(req, categoryCollectionRules);
  const result = await listAllCategories(actor, params);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Record<string, unknown>>(req, categoryGlobalCreateRules);
  return json(await createCategory(actor, input), { status: 201 });
});
