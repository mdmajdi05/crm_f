import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createDocument, listDocuments } from "@/modules/hrms/employees";
import { createDocumentRules, employeeIdRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, employeeIdRules, params);
  return json(await listDocuments(actor, params.id));
});

export const POST = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<Parameters<typeof createDocument>[2]>(
    req,
    createDocumentRules,
    params,
  );
  return json(await createDocument(actor, params.id, input), { status: 201 });
});
