import type { Pool } from "pg";
import { RateLimiterPostgres, RateLimiterRes } from "rate-limiter-flexible";
import { ApiError } from "./handler";
import { getPgPool } from "./pg";

const LIMITERS = {
  loginIp: { points: 5, duration: 15 * 60, table: "rate_limit_login_ip" },
  loginEmail: { points: 5, duration: 15 * 60, table: "rate_limit_login_email" },
  otpIp: { points: 20, duration: 60 * 60, table: "rate_limit_otp_ip" },
  enquiry: { points: 10, duration: 60 * 60, table: "rate_limit_enquiry" },
  sendEmail: { points: 30, duration: 60 * 60, table: "rate_limit_send_email" },
} as const;

type LimiterName = keyof typeof LIMITERS;
type Limiters = Record<LimiterName, RateLimiterPostgres>;

const globalForLimits = globalThis as unknown as {
  rateLimitLimiters?: Limiters;
  rateLimitLimitersReady?: Promise<Limiters>;
};

/**
 * RateLimiterPostgres sends named prepared statements. Connection poolers
 * (including the Prisma Postgres dev proxy) can reuse a server-side session
 * across client sockets, so preparing the same name again fails with 42P05.
 * Dropping the optional statement name keeps the queries parameterised while
 * letting PostgreSQL use anonymous statements, which never collide.
 */
function anonymousQueryClient(pool: Pool) {
  return {
    query(config: unknown, ...rest: unknown[]) {
      if (typeof config === "string") {
        return (pool.query as (...args: unknown[]) => unknown)(config, ...rest);
      }
      if (config && typeof config === "object" && "name" in config) {
        const { name: _name, ...unnamed } = config as Record<string, unknown>;
        return (pool.query as (...args: unknown[]) => unknown)(unnamed, ...rest);
      }
      return (pool.query as (...args: unknown[]) => unknown)(config, ...rest);
    },
  };
}

function createLimiters(pool: Pool): Limiters {
  const client = anonymousQueryClient(pool);
  const entries = (
    Object.entries(LIMITERS) as Array<[LimiterName, (typeof LIMITERS)[LimiterName]]>
  ).map(([name, config]) => [
    name,
    new RateLimiterPostgres({
      storeClient: client,
      storeType: "pool",
      tableName: config.table,
      keyPrefix: name,
      points: config.points,
      duration: config.duration,
      tableCreated: true,
    }),
  ]);
  return Object.fromEntries(entries) as Limiters;
}

function limiters(): Promise<Limiters> {
  if (globalForLimits.rateLimitLimiters) {
    return Promise.resolve(globalForLimits.rateLimitLimiters);
  }
  globalForLimits.rateLimitLimitersReady ??= (async () => {
    const pool = getPgPool();

    for (const config of Object.values(LIMITERS)) {
      await pool.query(
        `CREATE TABLE IF NOT EXISTS "${config.table}" (
          key varchar(255) PRIMARY KEY,
          points integer NOT NULL DEFAULT 0,
          expire bigint
        );`,
      );
    }

    globalForLimits.rateLimitLimiters = createLimiters(pool);
    return globalForLimits.rateLimitLimiters;
  })().catch((error) => {
    globalForLimits.rateLimitLimitersReady = undefined;
    throw error;
  });
  return globalForLimits.rateLimitLimitersReady;
}

function tooMany(retryAfterMs: number): ApiError {
  return new ApiError(429, "RATE_LIMITED", [
    { retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) },
  ]);
}

async function consume(limiter: RateLimiterPostgres, key: string): Promise<void> {
  try {
    await limiter.consume(key);
  } catch (rejection) {
    if (rejection instanceof RateLimiterRes) throw tooMany(rejection.msBeforeNext);
    if (rejection instanceof Error) throw rejection;
    if (rejection && typeof rejection === "object" && "msBeforeNext" in rejection) {
      throw tooMany(Number((rejection as { msBeforeNext: number }).msBeforeNext));
    }
    throw new ApiError(429, "RATE_LIMITED");
  }
}

/** 5 attempts per 15 minutes, counted both per IP and per email. */
export async function rateLimitLogin(ip: string, email: string): Promise<void> {
  const instance = await limiters();
  await consume(instance.loginIp, ip);
  await consume(instance.loginEmail, email.trim().toLowerCase());
}

/** Limits OTP sends per IP so unknown addresses cannot be probed in bulk. */
export async function rateLimitOtp(ip: string): Promise<void> {
  const instance = await limiters();
  await consume(instance.otpIp, ip);
}

/** Public enquiry form: 10 per hour per IP. */
export async function rateLimitEnquiry(ip: string): Promise<void> {
  const instance = await limiters();
  await consume(instance.enquiry, ip);
}

/** Outbound email: 30 per user per hour. */
export async function rateLimitSend(userId: string): Promise<void> {
  const instance = await limiters();
  await consume(instance.sendEmail, userId);
}
