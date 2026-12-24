import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { getCmsSummary } from "@/modules/cms/websites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  return json(await getCmsSummary(actor));
});
