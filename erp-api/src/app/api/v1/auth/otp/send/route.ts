import type { OtpPurpose } from "@/generated/prisma/enums";
import { auditRequest } from "@/lib/audit";
import { getClientIp, json, route } from "@/lib/handler";
import { rateLimitOtp } from "@/lib/rateLimit";
import { validate } from "@/lib/validate";
import { sendOtpForEmail } from "@/modules/auth/service";
import { otpSendRules } from "@/modules/auth/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GENERIC_MESSAGE = "If the account is eligible, a six-digit code has been sent.";

export const POST = route(async (req) => {
  const input = await validate<{ email: string; purpose: OtpPurpose }>(req, otpSendRules);
  await rateLimitOtp(getClientIp(req));

  await sendOtpForEmail(input.email, input.purpose);

  await auditRequest(req, {
    action: "auth.otp_send",
    entity: "OtpCode",
    meta: { purpose: input.purpose },
  });

  return json({ message: GENERIC_MESSAGE });
});
