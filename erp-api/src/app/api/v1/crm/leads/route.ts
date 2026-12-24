import type { Department } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createManualLead } from "@/modules/crm/emails";
import { manualLeadRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{
    websiteId: string;
    contactName: string;
    company: string;
    email?: string;
    phone?: string;
    notes?: string;
    department: Department;
  }>(req, manualLeadRules);

  return json(await createManualLead(actor, input), { status: 201 });
});
