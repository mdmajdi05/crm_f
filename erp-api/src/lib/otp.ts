import { createHmac, randomInt } from "node:crypto";
import type { OtpPurpose } from "@/generated/prisma/enums";
import { signSetupToken } from "./auth";
import { prisma } from "./db";
import { getEnv } from "./env";
import { ApiError, timingSafeEqual } from "./handler";
import { sendOtpEmail } from "./mailer";

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_HOURLY_LIMIT = 5;
export const OTP_MAX_ATTEMPTS = 5;

export function generateOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/** OTPs are stored as HMAC-SHA256(pepper, code) and never in plain text. */
export function hashOtp(code: string): string {
  return createHmac("sha256", getEnv().OTP_PEPPER).update(code, "utf8").digest("hex");
}

export function otpMatches(code: string, storedHash: string): boolean {
  return timingSafeEqual(hashOtp(code), storedHash);
}

export function isOtpExpired(expiresAt: Date, now = Date.now()): boolean {
  return expiresAt.getTime() <= now;
}

export function otpCooldownRemainingMs(lastCreatedAt: Date | null, now = Date.now()): number {
  if (!lastCreatedAt) return 0;
  return Math.max(0, OTP_RESEND_COOLDOWN_MS - (now - lastCreatedAt.getTime()));
}

export interface OtpTarget {
  id: string;
  email: string;
}

/**
 * Creates a new OTP, invalidating older unused ones for the same purpose, and
 * emails it. Throws 429 when the 60 s cooldown or the hourly cap is exceeded.
 */
export async function sendOtp(user: OtpTarget, purpose: OtpPurpose): Promise<{ expiresAt: Date }> {
  const now = new Date();

  const last = await prisma.otpCode.findFirst({
    where: { userId: user.id, purpose, usedAt: null },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });

  const remaining = otpCooldownRemainingMs(last?.createdAt ?? null, now.getTime());
  if (remaining > 0) {
    throw new ApiError(429, "OTP_COOLDOWN", [{ retryAfterSeconds: Math.ceil(remaining / 1000) }]);
  }

  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const count = await prisma.otpCode.count({
    where: { userId: user.id, purpose, createdAt: { gte: hourAgo } },
  });
  if (count >= OTP_HOURLY_LIMIT) {
    throw new ApiError(429, "OTP_LIMIT_REACHED", [{ retryAfterSeconds: 3600 }]);
  }

  const code = generateOtpCode();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  await prisma.$transaction([
    prisma.otpCode.updateMany({
      where: { userId: user.id, purpose, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.otpCode.create({
      data: { userId: user.id, purpose, codeHash: hashOtp(code), expiresAt },
    }),
  ]);

  await sendOtpEmail(user.email, code, purpose);
  return { expiresAt };
}

/**
 * Verifies an OTP. The attempt counter is incremented with a conditional update
 * before comparing, so parallel guesses cannot exceed the limit.
 */
export async function verifyOtp(
  userId: string,
  purpose: OtpPurpose,
  code: string,
): Promise<{ setupToken: string }> {
  const row = await prisma.otpCode.findFirst({
    where: { userId, purpose, usedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, codeHash: true, expiresAt: true },
  });

  if (!row) throw new ApiError(400, "OTP_INVALID");
  if (isOtpExpired(row.expiresAt)) throw new ApiError(400, "OTP_EXPIRED");

  const claimed = await prisma.otpCode.updateMany({
    where: {
      id: row.id,
      usedAt: null,
      attempts: { lt: OTP_MAX_ATTEMPTS },
      expiresAt: { gt: new Date() },
    },
    data: { attempts: { increment: 1 } },
  });

  if (claimed.count === 0) throw new ApiError(429, "OTP_TOO_MANY_ATTEMPTS");

  if (!otpMatches(code, row.codeHash)) {
    throw new ApiError(422, "OTP_INVALID");
  }

  const consumed = await prisma.otpCode.updateMany({
    where: { id: row.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (consumed.count === 0) throw new ApiError(400, "OTP_INVALID");

  return { setupToken: signSetupToken(userId, purpose) };
}
