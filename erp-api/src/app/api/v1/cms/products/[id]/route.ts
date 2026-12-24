import { param } from "express-validator";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deleteProductById, getProductById, updateProductById } from "@/modules/cms/resources";
import { productGlobalUpdateRules } from "@/modules/cms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

const idRules = [param("id").isString().trim().isLength({ min: 1, max: 64 })];

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await validate<Params>(req, idRules, await ctx.params);
  return json(await getProductById(actor, params.id));
});

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<Record<string, unknown>>(req, productGlobalUpdateRules, params);
  return json(await updateProductById(actor, params.id, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await validate<Params>(req, idRules, await ctx.params);
  return json(await deleteProductById(actor, params.id));
});
