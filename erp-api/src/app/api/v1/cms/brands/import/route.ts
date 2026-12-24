import { getSessionUser } from "@/lib/auth";
import { json, readJson, route } from "@/lib/handler";
import { importBrands, readBrandImportPayload } from "@/modules/cms/imports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const body = await readJson<unknown>(req, MAX_IMPORT_BYTES);

  // A bare array is accepted as a shorthand; `{ brands, appMap }` maps app1/app2.
  const payload = readBrandImportPayload(Array.isArray(body) ? { brands: body } : body);
  return json(await importBrands(actor, payload));
});
