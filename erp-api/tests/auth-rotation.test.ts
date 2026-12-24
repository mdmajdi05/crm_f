import { beforeEach, describe, expect, it, vi } from "vitest";

interface RefreshRow {
  id: string;
  userId: string;
  familyId: string;
  revokedAt: Date | null;
  expiresAt: Date;
}

const h = vi.hoisted(() => ({
  state: {
    row: null as RefreshRow | null,
    user: null as Record<string, unknown> | null,
    claimCount: 1,
  },
  refreshFindUnique: vi.fn(),
  refreshUpdateMany: vi.fn(),
  refreshCreate: vi.fn(),
  userFindUnique: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    refreshToken: {
      findUnique: h.refreshFindUnique,
      updateMany: h.refreshUpdateMany,
      create: h.refreshCreate,
    },
    user: { findUnique: h.userFindUnique },
  },
}));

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
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  };
}

describe("refresh token rotation", () => {
  beforeEach(() => {
    h.state.row = row();
    h.state.user = activeUser;
    h.state.claimCount = 1;
    h.refreshFindUnique.mockImplementation(async () => h.state.row);
    h.refreshUpdateMany.mockImplementation(async () => ({ count: h.state.claimCount }));
    h.refreshCreate.mockResolvedValue({});
    h.userFindUnique.mockImplementation(async () => h.state.user);
  });

  it("rotates a valid token inside the same family", async () => {
    const { rotateSession } = await import("@/lib/auth");
    const result = await rotateSession("plain-token");

    expect(result.user.id).toBe("u1");
    expect(result.tokens.accessToken).toBeTruthy();
    expect(result.tokens.refreshToken).toBeTruthy();
    expect(h.refreshCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ familyId: "family-1", userId: "u1" }),
      }),
    );
  });

  it("treats a replayed token as theft and revokes the whole family", async () => {
    h.state.row = row({ revokedAt: new Date() });

    const { rotateSession } = await import("@/lib/auth");
    await expect(rotateSession("plain-token")).rejects.toMatchObject({
      status: 401,
      code: "REFRESH_TOKEN_REUSED",
    });
    expect(h.refreshUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ familyId: "family-1" }) }),
    );
    expect(h.refreshCreate).not.toHaveBeenCalled();
  });

  it("rejects an expired token", async () => {
    h.state.row = row({ expiresAt: new Date(Date.now() - 1_000) });

    const { rotateSession } = await import("@/lib/auth");
    await expect(rotateSession("plain-token")).rejects.toMatchObject({
      status: 401,
      code: "INVALID_REFRESH_TOKEN",
    });
    expect(h.refreshCreate).not.toHaveBeenCalled();
  });

  it("revokes the family when two rotations claim the same row", async () => {
    h.state.claimCount = 0;

    const { rotateSession } = await import("@/lib/auth");
    await expect(rotateSession("plain-token")).rejects.toMatchObject({
      code: "REFRESH_TOKEN_REUSED",
    });
    expect(h.refreshCreate).not.toHaveBeenCalled();
  });

  it("revokes the family when the user is no longer active", async () => {
    h.state.user = { ...activeUser, status: "DISABLED" };

    const { rotateSession } = await import("@/lib/auth");
    await expect(rotateSession("plain-token")).rejects.toMatchObject({ status: 401 });
    expect(h.refreshCreate).not.toHaveBeenCalled();
  });
});
