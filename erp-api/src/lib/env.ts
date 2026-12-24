export interface Env {
  DATABASE_URL: string;
  APP_ORIGIN: string;
  JWT_ACCESS_SECRET: string;
  OTP_PEPPER: string;
  RESEND_API_KEY: string;
  RESEND_WEBHOOK_SECRET: string;
  AUTH_FROM_EMAIL: string;
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_API_KEY: string;
  CLOUDINARY_API_SECRET: string;
  SEED_SUPERADMIN_EMAIL: string;
  SEED_SUPERADMIN_PASSWORD: string;
}

const REQUIRED: (keyof Env)[] = [
  "DATABASE_URL",
  "APP_ORIGIN",
  "JWT_ACCESS_SECRET",
  "OTP_PEPPER",
  "RESEND_API_KEY",
  "RESEND_WEBHOOK_SECRET",
  "AUTH_FROM_EMAIL",
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "SEED_SUPERADMIN_EMAIL",
  "SEED_SUPERADMIN_PASSWORD",
];

let cached: Env | undefined;

/**
 * Reads and validates the environment once. Never import this at module scope in
 * a way that runs during `next build`: route handlers call it per request.
 */
export function getEnv(): Env {
  if (cached) return cached;

  const missing = REQUIRED.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  cached = Object.fromEntries(
    REQUIRED.map((key) => [key, process.env[key] as string]),
  ) as unknown as Env;
  return cached;
}

/** Test helper: force the next getEnv() call to re-read process.env. */
export function resetEnvCache(): void {
  cached = undefined;
}

export const JWT_ISSUER = "erp-api";
export const ACCESS_AUDIENCE = "erp-web";
export const SETUP_AUDIENCE = "erp-setup";
