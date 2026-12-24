import type { Department, EmailCategory, EmailLabel, LeadStatus } from "@/generated/prisma/enums";
import { getSessionUser } from "@/lib/auth";
import { json, paged, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { createManualEmail, listEmails } from "@/modules/crm/emails";
import { emailListRules, manualEmailRules } from "@/modules/crm/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type EmailFilters = {
  websiteId?: string;
  category?: EmailCategory;
  department?: Department;
  label?: EmailLabel;
  leadStatus?: LeadStatus;
  teamId?: string;
  assigneeId?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
  sort?: string;
  order?: "asc" | "desc";
};

export const GET = route(async (req) => {
  const actor = await getSessionUser(req);
  const filters = await validate<EmailFilters>(req, emailListRules);

  const result = await listEmails(actor, filters);
  return paged(result.items, result.meta);
});

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  const input = await validate<{
    websiteId: string;
    fromName: string;
    fromAddress: string;
    subject: string;
    textBody: string;
    department: Department;
  }>(req, manualEmailRules);

  return json(await createManualEmail(actor, input), { status: 201 });
});
