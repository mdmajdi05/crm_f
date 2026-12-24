import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { updateContract } from "@/modules/hrms/employees";
import { updateContractRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string; contractId: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<Parameters<typeof updateContract>[3]>(
    req,
    updateContractRules,
    params,
  );
  return json(await updateContract(actor, params.id, params.contractId, input));
});
