import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { decideRegularization } from "@/modules/hrms/attendance";
import { regularizationDecisionRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{ decision: "APPROVED" | "REJECTED"; reviewNote?: string | null }>(
    req,
    regularizationDecisionRules,
    params,
  );
  return json(await decideRegularization(actor, params.id, input));
});
