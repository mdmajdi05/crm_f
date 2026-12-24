import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { sendEmail } from "@/modules/crm/emails";
import { sendEmailRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{
    websiteId?: string | null;
    to: string;
    templateId?: string | null;
    subject: string;
    body: string;
    parentEmailId?: string | null;
  }>(req, sendEmailRules);

  return json(await sendEmail(actor, input), { status: 201 });
});
