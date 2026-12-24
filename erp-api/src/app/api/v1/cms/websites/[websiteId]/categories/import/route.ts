import { getSessionUser } from "@/lib/auth";
import { json, readJson, route } from "@/lib/handler";
import { importCategories } from "@/modules/cms/imports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

type Params = { websiteId: string };

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const rows = await readJson<unknown[]>(req, MAX_IMPORT_BYTES);

  const result = await importCategories(actor, params.websiteId, rows);
  return json(result);
});
