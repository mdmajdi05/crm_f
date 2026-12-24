import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { compare, hash } from "bcrypt";
import jwt, { type JwtPayload } from "jsonwebtoken";
import type { NextRequest, NextResponse } from "next/server";
import type { ModuleName, Role } from "@/generated/prisma/enums";
import { prisma } from "./db";
import { ACCESS_AUDIENCE, getEnv, JWT_ISSUER, SETUP_AUDIENCE } from "./env";
import { ApiError } from "./handler";

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SETUP_TTL = "10m";
const BCRYPT_COST = 12;

export interface Membership {
  module: ModuleName;
  role: Role;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  isSuperAdmin: boolean;
  isDeveloper: boolean;
  status: "PENDING" | "ACTIVE" | "DISABLED";
  memberships: Membership[];
  /** Primary team (member of, else leader of) used for team-scoped UI. */
  teamId?: string;
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

export interface SetupClaims {
  userId: string;
  purpose: "VERIFY_EMAIL" | "RESET_PASSWORD";
}

const sessionSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  avatarUrl: true,
  isSuperAdmin: true,
  isDeveloper: true,
  status: true,
  memberships: { select: { module: true, role: true } },
  teams: { select: { teamId: true }, orderBy: { teamId: "asc" }, take: 1 },
  ledTeams: { select: { id: true }, orderBy: { id: "asc" }, take: 1 },
} as const;

let dummyPasswordHash: string | undefined;

async function getDummyPasswordHash(): Promise<string> {
  dummyPasswordHash ??= await hash("this-password-is-never-valid", BCRYPT_COST);
  return dummyPasswordHash;
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return compare(password, passwordHash);
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function signAccessToken(userId: string, familyId: string): string {
  return jwt.sign({ sub: userId, typ: "access", fam: familyId }, getEnv().JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    expiresIn: ACCESS_TTL_SECONDS,
    issuer: JWT_ISSUER,
    audience: ACCESS_AUDIENCE,
  });
}

export interface AccessClaims {
  userId: string;
  familyId?: string;
}

export function verifyAccessToken(token: string): AccessClaims {
  try {
    const payload = jwt.verify(token, getEnv().JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: ACCESS_AUDIENCE,
    }) as JwtPayload;

    if (typeof payload === "string" || payload.typ !== "access" || !payload.sub) {
      throw new Error("Malformed access token");
    }
    return {
      userId: payload.sub,
      familyId: typeof payload.fam === "string" ? payload.fam : undefined,
    };
  } catch {
    throw new ApiError(401, "UNAUTHENTICATED");
  }
}

export function signSetupToken(userId: string, purpose: SetupClaims["purpose"]): string {
  return jwt.sign({ sub: userId, typ: "setup", purpose }, getEnv().JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    expiresIn: SETUP_TTL,
    issuer: JWT_ISSUER,
    audience: SETUP_AUDIENCE,
  });
}

export function verifySetupToken(token: string): SetupClaims {
  try {
    const payload = jwt.verify(token, getEnv().JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: SETUP_AUDIENCE,
    }) as JwtPayload;

    if (
      typeof payload === "string" ||
      payload.typ !== "setup" ||
      !payload.sub ||
      (payload.purpose !== "VERIFY_EMAIL" && payload.purpose !== "RESET_PASSWORD")
    ) {
      throw new Error("Malformed setup token");
    }

    return { userId: payload.sub, purpose: payload.purpose };
  } catch {
    throw new ApiError(401, "SETUP_TOKEN_INVALID");
  }
}

function cookieBase() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
  };
}

export function csrfCookieOptions() {
  return {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}

export function setCsrfCookie(response: NextResponse, token: string): void {
  response.cookies.set("csrf_token", token, csrfCookieOptions());
}

export function newCsrfToken(): string {
  return randomBytes(32).toString("hex");
}

export function setSessionCookies(response: NextResponse, tokens: SessionTokens): void {
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    ...cookieBase(),
    path: "/",
    maxAge: ACCESS_TTL_SECONDS,
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...cookieBase(),
    path: "/api/v1/auth",
    maxAge: Math.floor(REFRESH_TTL_MS / 1000),
  });
}

export function clearSessionCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, "", { ...cookieBase(), path: "/", maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, "", {
    ...cookieBase(),
    path: "/api/v1/auth",
    maxAge: 0,
  });
}

interface RefreshRow {
  id: string;
  userId: string;
  familyId: string;
  revokedAt: Date | null;
  expiresAt: Date;
}

async function createRefreshToken(userId: string, familyId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await prisma.refreshToken.create({
    data: {
      userId,
      familyId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });
  return token;
}

async function issueTokens(userId: string, familyId = randomBytes(16).toString("hex")) {
  const refreshToken = await createRefreshToken(userId, familyId);
  return { accessToken: signAccessToken(userId, familyId), refreshToken };
}

async function revokeFamily(familyId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function login(
  email: string,
  password: string,
): Promise<{ user: SessionUser; tokens: SessionTokens }> {
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { ...sessionSelect, passwordHash: true, emailVerifiedAt: true },
  });

  if (!user) {
    await compare(password, await getDummyPasswordHash());
    throw new ApiError(401, "INVALID_CREDENTIALS");
  }

  const passwordMatches = user.passwordHash
    ? await compare(password, user.passwordHash)
    : await compare(password, await getDummyPasswordHash());

  if (!passwordMatches || !user.passwordHash) {
    throw new ApiError(401, "INVALID_CREDENTIALS");
  }

  if (user.status === "DISABLED") throw new ApiError(403, "ACCOUNT_DISABLED");
  if (user.status !== "ACTIVE" || !user.emailVerifiedAt) {
    throw new ApiError(403, "EMAIL_NOT_VERIFIED");
  }

  const tokens = await issueTokens(user.id);
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      isSuperAdmin: user.isSuperAdmin,
      isDeveloper: user.isDeveloper,
      status: user.status,
      memberships: user.memberships,
      teamId: user.teams[0]?.teamId ?? user.ledTeams[0]?.id,
    },
    tokens,
  };
}

export async function rotateSession(
  refreshToken: string | undefined,
): Promise<{ user: SessionUser; tokens: SessionTokens }> {
  if (!refreshToken) throw new ApiError(401, "UNAUTHENTICATED");

  const row = (await prisma.refreshToken.findUnique({
    where: { tokenHash: sha256(refreshToken) },
  })) as RefreshRow | null;

  if (!row) throw new ApiError(401, "INVALID_REFRESH_TOKEN");

  if (row.revokedAt) {
    // A rotated token was replayed: assume theft and revoke the whole family.
    await revokeFamily(row.familyId);
    throw new ApiError(401, "REFRESH_TOKEN_REUSED");
  }

  if (row.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(401, "INVALID_REFRESH_TOKEN");
  }

  const claimed = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (claimed.count === 0) {
    await revokeFamily(row.familyId);
    throw new ApiError(401, "REFRESH_TOKEN_REUSED");
  }

  const user = await prisma.user.findUnique({
    where: { id: row.userId },
    select: sessionSelect,
  });
  if (user?.status !== "ACTIVE") {
    await revokeFamily(row.familyId);
    throw new ApiError(401, "UNAUTHENTICATED");
  }

  const tokens = await issueTokens(user.id, row.familyId);
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      isSuperAdmin: user.isSuperAdmin,
      isDeveloper: user.isDeveloper,
      status: user.status,
      memberships: user.memberships,
      teamId: user.teams[0]?.teamId ?? user.ledTeams[0]?.id,
    },
    tokens,
  };
}

export async function revokeSession(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: sha256(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getSessionUser(req: NextRequest): Promise<SessionUser> {
  const token = req.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) throw new ApiError(401, "UNAUTHENTICATED");

  const claims = verifyAccessToken(token);
  if (claims.familyId) {
    // A revoked device family must lose access immediately, not when its JWT expires.
    const active = await prisma.refreshToken.findFirst({
      where: {
        userId: claims.userId,
        familyId: claims.familyId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (!active) throw new ApiError(401, "SESSION_REVOKED");
  }

  const user = await loadSessionUserById(claims.userId);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED");
  return user;
}

/** Returns the refresh-token family id of the request's current session, if present. */
export function currentSessionFamily(req: NextRequest): string | undefined {
  const token = req.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return undefined;
  try {
    return verifyAccessToken(token).familyId;
  } catch {
    return undefined;
  }
}

export async function loadSessionUserById(userId: string): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: sessionSelect });
  if (user?.status !== "ACTIVE") return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    isSuperAdmin: user.isSuperAdmin,
    isDeveloper: user.isDeveloper,
    status: user.status,
    memberships: user.memberships,
    teamId: user.teams[0]?.teamId ?? user.ledTeams[0]?.id,
  };
}

/** Starts a fresh session (new refresh-token family) for an authenticated user. */
export async function startSession(userId: string): Promise<SessionTokens> {
  return issueTokens(userId);
}

export interface SessionSummary {
  id: string;
  current: boolean;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
}

/** Lists active device sessions (one per refresh-token family) for the profile screen. */
export async function listSessions(
  userId: string,
  currentFamilyId?: string,
): Promise<SessionSummary[]> {
  const now = new Date();
  const active = await prisma.refreshToken.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
    select: { familyId: true, createdAt: true, expiresAt: true },
  });

  const sessions = new Map<string, SessionSummary>();
  for (const row of active) {
    const existing = sessions.get(row.familyId);
    if (!existing) {
      sessions.set(row.familyId, {
        id: row.familyId,
        current: row.familyId === currentFamilyId,
        createdAt: row.createdAt.toISOString(),
        lastUsedAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
      });
    }
  }

  // The earliest row in a family is when the device first signed in.
  const families = [...sessions.keys()];
  if (families.length > 0) {
    const firstRows = await prisma.refreshToken.groupBy({
      by: ["familyId"],
      where: { userId, familyId: { in: families } },
      _min: { createdAt: true },
    });
    for (const row of firstRows) {
      const session = sessions.get(row.familyId);
      if (session && row._min.createdAt) {
        session.createdAt = row._min.createdAt.toISOString();
      }
    }
  }

  return [...sessions.values()];
}

/** Revokes every refresh token belonging to one device session (family). */
export async function revokeSessionFamily(userId: string, familyId: string): Promise<boolean> {
  const result = await prisma.refreshToken.updateMany({
    where: { userId, familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count > 0;
}
