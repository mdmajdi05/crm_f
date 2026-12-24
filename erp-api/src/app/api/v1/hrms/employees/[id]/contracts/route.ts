import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createContract, listContracts } from "@/modules/hrms/employees";
import { createContractRules, employeeIdRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, employeeIdRules, params);
  return json(await listContracts(actor, params.id));
});

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<Parameters<typeof createContract>[2]>(
    req,
    createContractRules,
    params,
  );
  return json(await createContract(actor, params.id, input), { status: 201 });
});
