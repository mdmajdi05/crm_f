import { getSessionUser } from "@/lib/auth";
import { ApiError, json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getResource, isResourceName } from "@/modules/cms/resources";
import { resourceIdRules } from "@/modules/cms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { websiteId: string; resource: string; id: string };

function resolveResource(name: string) {
  if (!isResourceName(name)) throw new ApiError(404, "NOT_FOUND");
  return getResource(name);
}

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const resource = resolveResource(params.resource);

  await validate(req, resourceIdRules, params);
  return json(await resource.get(actor, params.websiteId, params.id));
});

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const resource = resolveResource(params.resource);

  const input = await validate<Record<string, unknown>>(req, resource.updateRules, params);
  return json(await resource.update(actor, params.websiteId, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const resource = resolveResource(params.resource);

  await validate(req, resourceIdRules, params);
  return json(await resource.remove(actor, params.websiteId, params.id));
});
