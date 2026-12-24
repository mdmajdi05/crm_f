import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { decideLeaveRequest } from "@/modules/hrms/leave";
import { leaveDecisionRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{ decision: "APPROVED" | "REJECTED"; comment?: string | null }>(
    req,
    leaveDecisionRules,
    params,
  );
  return json(await decideLeaveRequest(actor, params.id, input));
});
