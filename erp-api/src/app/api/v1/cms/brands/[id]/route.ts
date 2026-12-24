import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { type BrandInput, deleteBrand, getBrand, updateBrand } from "@/modules/cms/brands";
import { brandIdRules, brandUpdateRules } from "@/modules/cms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, brandIdRules, params);
  return json(await getBrand(actor, params.id));
});

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<Partial<BrandInput>>(req, brandUpdateRules, params);
  return json(await updateBrand(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, brandIdRules, params);
  return json(await deleteBrand(actor, params.id));
});
