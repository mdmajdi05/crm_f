import type { Department } from "@/generated/prisma/enums";
import { auditRequest } from "@/lib/audit";
import { getClientIp, json, route } from "@/lib/handler";
import { rateLimitEnquiry } from "@/lib/rateLimit";
import { validate } from "@/lib/validate";
import { createEnquiry } from "@/modules/public/service";
import { enquiryRules } from "@/modules/public/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { domain: string };

export const POST = route<Params>(async (req, ctx) => {
  const params = await ctx.params;
  await rateLimitEnquiry(getClientIp(req));

  const input = await validate<{
    name: string;
    email: string;
    message: string;
    department: Department;
    subject?: string;
    company?: string;
    honeypot?: string;
  }>(req, enquiryRules);

  const apiKey = req.headers.get("x-api-key") ?? "";
  const result = await createEnquiry(params.domain, apiKey, input);

  await auditRequest(req, {
    action: "enquiry.create",
    entity: "Email",
    meta: { domain: params.domain, department: input.department },
  });

  return json(result, { status: 201 });
});
