import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACCESS_AUDIENCE, JWT_ISSUER } from "@/lib/env";

interface RefreshRow {
  id: string;
  userId: string;
  familyId: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

const h = vi.hoisted(() => ({
  state: {
    active: [] as RefreshRow[],
    firstRows: [] as Array<{ familyId: string; _min: { createdAt: Date | null } }>,
    family: null as Record<string, unknown> | null,
    user: null as Record<string, unknown> | null,
    revokedCount: 1,
  },
  refreshFindMany: vi.fn(),
  refreshGroupBy: vi.fn(),
  refreshFindFirst: vi.fn(),
  refreshUpdateMany: vi.fn(),
  userFindUnique: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    refreshToken: {
      findMany: h.refreshFindMany,
      groupBy: h.refreshGroupBy,
      findFirst: h.refreshFindFirst,
      updateMany: h.refreshUpdateMany,
    },
    user: { findUnique: h.userFindUnique },
  },
}));

const now = new Date("2026-12-17T10:00:00.000Z");
const activeUser = {
  id: "u1",
  name: "Test User",
  email: "test@example.com",
  phone: null,
  avatarUrl: null,
  isSuperAdmin: false,
  isDeveloper: false,
  status: "ACTIVE",
  memberships: [{ module: "CRM", role: "MEMBER" }],
  teams: [],
  ledTeams: [],
};

function row(overrides: Partial<RefreshRow> = {}): RefreshRow {
  return {
    id: "rt1",
    userId: "u1",
    familyId: "family-1",
    createdAt: new Date(now.getTime() - 3_600_000),
    expiresAt: new Date(now.getTime() + 6 * 24 * 3_600_000),
    revokedAt: null,
    ...overrides,
  };
}

function accessToken(familyId?: string): string {
  const payload: Record<string, unknown> = { sub: "u1", typ: "access" };
  if (familyId) payload.fam = familyId;
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET as string, {
    algorithm: "HS256",
    expiresIn: 900,
    issuer: JWT_ISSUER,
    audience: ACCESS_AUDIENCE,
  });
}

function requestWith(token?: string) {
  return {
    cookies: {
      get: (name: string) =>
        name === "access_token" && token ? { name, value: token } : undefined,
    },
  } as unknown as Parameters<typeof import("@/lib/auth").getSessionUser>[0];
}

describe("device sessions", () => {
  beforeEach(() => {
    h.state.active = [row(), row({ id: "rt2", familyId: "family-2" })];
    h.state.firstRows = [
      { familyId: "family-1", _min: { createdAt: new Date(now.getTime() - 5_400_000) } },
    ];
    h.state.family = { id: "rt1" };
    h.state.user = activeUser;
    h.state.revokedCount = 1;
    h.refreshFindMany.mockImplementation(async () => h.state.active);
    h.refreshGroupBy.mockImplementation(async () => h.state.firstRows);
    h.refreshFindFirst.mockImplementation(async () => h.state.family);
    h.refreshUpdateMany.mockImplementation(async () => ({ count: h.state.revokedCount }));
    h.userFindUnique.mockImplementation(async () => h.state.user);
  });

  it("embeds the refresh-token family in the access token", async () => {
    const { verifyAccessToken } = await import("@/lib/auth");
    const claims = verifyAccessToken(accessToken("family-7"));

    expect(claims).toEqual({ userId: "u1", familyId: "family-7" });
  });

  it("lists one entry per active family and marks the current device", async () => {
    const { listSessions } = await import("@/lib/auth");
    const sessions = await listSessions("u1", "family-2");

    expect(sessions).toHaveLength(2);
    expect(sessions.find((session) => session.id === "family-1")).toMatchObject({
      current: false,
      createdAt: new Date(now.getTime() - 5_400_000).toISOString(),
    });
    expect(sessions.find((session) => session.id === "family-2")).toMatchObject({
      current: true,
    });
    expect(h.refreshFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: "u1", revokedAt: null }),
      }),
    );
  });

  it("revokes every refresh token in one family only", async () => {
    const { revokeSessionFamily } = await import("@/lib/auth");
    const revoked = await revokeSessionFamily("u1", "family-2");

    expect(revoked).toBe(true);
    expect(h.refreshUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "u1", familyId: "family-2", revokedAt: null },
        data: expect.objectContaining({ revokedAt: expect.any(Date) }),
      }),
    );
  });

  it("reports a family with nothing left to revoke as not found", async () => {
    h.state.revokedCount = 0;
    const { revokeSessionFamily } = await import("@/lib/auth");
    await expect(revokeSessionFamily("u1", "missing")).resolves.toBe(false);
  });

  it("rejects access tokens whose device family was revoked", async () => {
    h.state.family = null;
    const { getSessionUser } = await import("@/lib/auth");
    await expect(getSessionUser(requestWith(accessToken("family-1")))).rejects.toMatchObject({
      status: 401,
      code: "SESSION_REVOKED",
    });
    expect(h.userFindUnique).not.toHaveBeenCalled();
  });

  it("accepts access tokens whose device family is still active", async () => {
    const { getSessionUser, currentSessionFamily } = await import("@/lib/auth");
    const request = requestWith(accessToken("family-1"));

    await expect(getSessionUser(request)).resolves.toMatchObject({ id: "u1" });
    expect(currentSessionFamily(request)).toBe("family-1");
  });

  it("keeps legacy tokens without a family claim working", async () => {
    const { getSessionUser } = await import("@/lib/auth");
    await expect(getSessionUser(requestWith(accessToken()))).resolves.toMatchObject({ id: "u1" });
    expect(h.refreshFindFirst).not.toHaveBeenCalled();
  });
});
