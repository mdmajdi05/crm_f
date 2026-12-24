import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { deleteDocument, updateDocument } from "@/modules/hrms/employees";
import { documentParamsRules, updateDocumentRules } from "@/modules/hrms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { id: string; docId: string };

export const PATCH = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  const input = await validate<{
    status?: "PENDING" | "VERIFIED" | "REJECTED" | "EXPIRED";
    note?: string | null;
    expiresAt?: string | null;
  }>(req, updateDocumentRules, params);
  return json(await updateDocument(actor, params.id, params.docId, input));
});

export const DELETE = route<Params>(async (req, ctx) => {
  const actor = await getSessionUser(req);
  const params = await ctx.params;
  await validate(req, documentParamsRules, params);
  return json(await deleteDocument(actor, params.id, params.docId));
});
