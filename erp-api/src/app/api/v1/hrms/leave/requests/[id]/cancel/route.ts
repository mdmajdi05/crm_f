import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { cancelLeaveRequest } from "@/modules/hrms/leave";
import { leaveRequestIdRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, leaveRequestIdRules, params);
  return json(await cancelLeaveRequest(actor, params.id));
});
