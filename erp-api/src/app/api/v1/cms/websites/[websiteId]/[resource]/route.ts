import { getSessionUser } from "@/lib/auth";
import { ApiError, json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getResource, isResourceName, type ResourceListParams } from "@/modules/cms/resources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { websiteId: string; resource: string };

function resolveResource(name: string) {
  if (!isResourceName(name)) throw new ApiError(404, "NOT_FOUND");
  return getResource(name);
}

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const resource = resolveResource(params.resource);

  const query = await validate<ResourceListParams>(req, resource.listRules, params);
  const { items, meta } = await resource.list(actor, params.websiteId, query);
  return paged(items, meta);
});

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const resource = resolveResource(params.resource);

  const input = await validate<Record<string, unknown>>(req, resource.createRules, params);
  return json(await resource.create(actor, params.websiteId, input), { status: 201 });
});
