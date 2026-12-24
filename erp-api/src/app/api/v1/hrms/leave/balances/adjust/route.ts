import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { adjustBalance } from "@/modules/hrms/leave";
import { adjustBalanceRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<Parameters<typeof adjustBalance>[1]>(req, adjustBalanceRules);
  return json(await adjustBalance(actor, input));
});
