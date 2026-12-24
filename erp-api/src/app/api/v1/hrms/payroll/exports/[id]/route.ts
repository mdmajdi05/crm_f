import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { getExport } from "@/modules/hrms/payroll";
import { exportIdRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, exportIdRules, params);
  return json(await getExport(actor, params.id));
});
