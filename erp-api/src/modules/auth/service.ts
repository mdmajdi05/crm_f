import type { OtpPurpose } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { hashPassword, revokeAllSessions, verifySetupToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { sendOtp, verifyOtp } from "@/lib/otp";

/**
 * Sends an OTP if (and only if) the account is eligible. Always resolves
 * without revealing whether the email exists; cooldown and hourly-cap hits are
 * swallowed so the endpoint can return the same 200 every time.
 */
export async function sendOtpForEmail(email: string, purpose: OtpPurpose): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, status: true },
  });
  if (!user || user.status === "DISABLED") return;

  if (purpose === "VERIFY_EMAIL" && user.status !== "PENDING") return;
  if (purpose === "RESET_PASSWORD" && user.status !== "ACTIVE") return;

  try {
    await sendOtp(user, purpose);
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) return;
    if (error instanceof ApiError && error.code === "EMAIL_SEND_FAILED") throw error;
    throw error;
  }
}

export async function verifyOtpForEmail(
  email: string,
  purpose: OtpPurpose,
  code: string,
): Promise<{ setupToken: string }> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, status: true },
  });

  if (!user || user.status === "DISABLED") throw new ApiError(422, "OTP_INVALID");
  if (purpose === "VERIFY_EMAIL" && user.status !== "PENDING") {
    throw new ApiError(422, "OTP_INVALID");
  }
  if (purpose === "RESET_PASSWORD" && user.status !== "ACTIVE") {
    throw new ApiError(422, "OTP_INVALID");
  }

  return verifyOtp(user.id, purpose, code);
}

/**
 * Consumes a setup token from verify-otp. VERIFY_EMAIL activates a pending
 * account; RESET_PASSWORD changes the password of an active account. Both
 * revoke every existing session.
 */
export async function setPasswordWithToken(
  setupToken: string,
  password: string,
): Promise<{ userId: string; purpose: OtpPurpose }> {
  const claims = verifySetupToken(setupToken);

  const user = await prisma.user.findUnique({
    where: { id: claims.userId },
    select: { id: true, status: true, emailVerifiedAt: true },
  });
  if (!user || user.status === "DISABLED") throw new ApiError(401, "SETUP_TOKEN_INVALID");

  const passwordHash = await hashPassword(password);

  if (claims.purpose === "VERIFY_EMAIL") {
    if (user.status !== "PENDING") throw new ApiError(401, "SETUP_TOKEN_INVALID");
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        status: "ACTIVE",
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
      },
    });
  } else {
    if (user.status !== "ACTIVE") throw new ApiError(403, "ACCOUNT_NOT_ACTIVE");
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
    });
  }

  await revokeAllSessions(user.id);
  await audit({
    actorId: user.id,
    action: claims.purpose === "VERIFY_EMAIL" ? "auth.activate" : "auth.password_reset",
    entity: "User",
    entityId: user.id,
  });

  return { userId: user.id, purpose: claims.purpose };
}
