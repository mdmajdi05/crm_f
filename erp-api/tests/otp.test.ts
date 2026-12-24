import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  latest: null as {
    id: string;
    codeHash: string;
    expiresAt: Date;
    createdAt: Date;
    usedAt: Date | null;
  } | null,
  claimCount: 1,
  consumeCount: 1,
  hourlyCount: 0,
}));

const otpCode = vi.hoisted(() => ({
  findFirst: vi.fn(async () => state.latest),
  updateMany: vi.fn(),
  create: vi.fn(async () => ({})),
  count: vi.fn(async () => state.hourlyCount),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    otpCode,
    $transaction: vi.fn(async (operations: unknown[]) => Promise.all(operations)),
  },
}));

vi.mock("@/lib/mailer", () => ({
  sendOtpEmail: vi.fn(async () => undefined),
}));

vi.mock("@/lib/auth", () => ({
  signSetupToken: vi.fn(() => "setup-token"),
}));

describe("OTP rules", () => {
  beforeEach(() => {
    state.latest = null;
    state.claimCount = 1;
    state.consumeCount = 1;
    state.hourlyCount = 0;
    otpCode.updateMany.mockReset();
    otpCode.updateMany.mockImplementation(async () => ({ count: state.claimCount }));
    otpCode.create.mockClear();
    otpCode.count.mockClear();
  });

  it("hashes with the pepper and compares in constant-time style", async () => {
    const { hashOtp, otpMatches } = await import("@/lib/otp");
    const hash = hashOtp("123456");

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashOtp("123456"));
    expect(hash).not.toBe(hashOtp("654321"));
    expect(otpMatches("123456", hash)).toBe(true);
    expect(otpMatches("000000", hash)).toBe(false);
  });

  it("treats the expiry instant as expired", async () => {
    const { isOtpExpired } = await import("@/lib/otp");
    const now = 1_700_000_000_000;

    expect(isOtpExpired(new Date(now), now)).toBe(true);
    expect(isOtpExpired(new Date(now - 1), now)).toBe(true);
    expect(isOtpExpired(new Date(now + 1), now)).toBe(false);
  });

  it("waits out the 60 second resend cooldown", async () => {
    const { otpCooldownRemainingMs } = await import("@/lib/otp");
    const now = 1_700_000_000_000;

    expect(otpCooldownRemainingMs(null, now)).toBe(0);
    expect(otpCooldownRemainingMs(new Date(now), now)).toBe(60_000);
    expect(otpCooldownRemainingMs(new Date(now - 59_000), now)).toBe(1_000);
    expect(otpCooldownRemainingMs(new Date(now - 60_000), now)).toBe(0);
  });

  it("rejects an expired code", async () => {
    const { hashOtp, verifyOtp } = await import("@/lib/otp");
    state.latest = {
      id: "otp-1",
      codeHash: hashOtp("123456"),
      expiresAt: new Date(Date.now() - 1_000),
      createdAt: new Date(),
      usedAt: null,
    };

    await expect(verifyOtp("u1", "VERIFY_EMAIL", "123456")).rejects.toMatchObject({
      status: 400,
      code: "OTP_EXPIRED",
    });
    expect(otpCode.updateMany).not.toHaveBeenCalled();
  });

  it("stops guessing after the attempt limit", async () => {
    const { hashOtp, verifyOtp } = await import("@/lib/otp");
    state.latest = {
      id: "otp-1",
      codeHash: hashOtp("123456"),
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
      usedAt: null,
    };
    state.claimCount = 0;

    await expect(verifyOtp("u1", "VERIFY_EMAIL", "123456")).rejects.toMatchObject({
      status: 429,
      code: "OTP_TOO_MANY_ATTEMPTS",
    });
  });

  it("consumes a correct code once and returns a setup token", async () => {
    const { hashOtp, verifyOtp } = await import("@/lib/otp");
    state.latest = {
      id: "otp-1",
      codeHash: hashOtp("123456"),
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
      usedAt: null,
    };

    const result = await verifyOtp("u1", "VERIFY_EMAIL", "123456");
    expect(result).toEqual({ setupToken: "setup-token" });
    expect(otpCode.updateMany).toHaveBeenCalledTimes(2);
  });

  it("rejects a wrong code without consuming it", async () => {
    const { hashOtp, verifyOtp } = await import("@/lib/otp");
    state.latest = {
      id: "otp-1",
      codeHash: hashOtp("123456"),
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
      usedAt: null,
    };

    await expect(verifyOtp("u1", "VERIFY_EMAIL", "000000")).rejects.toMatchObject({
      status: 422,
      code: "OTP_INVALID",
    });
    expect(otpCode.updateMany).toHaveBeenCalledTimes(1);
  });

  it("enforces the resend cooldown before issuing a new code", async () => {
    const { sendOtp } = await import("@/lib/otp");
    state.latest = {
      id: "otp-1",
      codeHash: "hash",
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
      usedAt: null,
    };

    await expect(
      sendOtp({ id: "u1", email: "test@example.com" }, "VERIFY_EMAIL"),
    ).rejects.toMatchObject({
      status: 429,
      code: "OTP_COOLDOWN",
    });
    expect(otpCode.create).not.toHaveBeenCalled();
  });

  it("enforces the hourly send cap", async () => {
    const { sendOtp } = await import("@/lib/otp");
    state.latest = null;
    state.hourlyCount = 5;

    await expect(
      sendOtp({ id: "u1", email: "test@example.com" }, "RESET_PASSWORD"),
    ).rejects.toMatchObject({
      status: 429,
      code: "OTP_LIMIT_REACHED",
    });
    expect(otpCode.create).not.toHaveBeenCalled();
  });
});
