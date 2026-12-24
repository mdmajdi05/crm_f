import type { OtpPurpose } from "@/generated/prisma/enums";
import { auditRequest } from "@/lib/audit";
import { json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { verifyOtpForEmail } from "@/modules/auth/service";
import { otpVerifyRules } from "@/modules/auth/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const input = await validate<{ email: string; purpose: OtpPurpose; code: string }>(
    req,
    otpVerifyRules,
  );

  const result = await verifyOtpForEmail(input.email, input.purpose, input.code);

  await auditRequest(req, {
    action: "auth.otp_verify",
    entity: "OtpCode",
    meta: { purpose: input.purpose },
  });

  return json(result);
});
