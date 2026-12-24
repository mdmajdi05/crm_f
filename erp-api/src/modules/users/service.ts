import type { ModuleName, Role, UserStatus } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { revokeAllSessions, type SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { sendOtp } from "@/lib/otp";
import { canManageCrmUsers, isCrmAdmin, requireModule } from "@/lib/rbac";
import { serializeUser, type UserWithRelations, userInclude } from "./serializer";

export interface MembershipInput {
  module: ModuleName;
  role: Role;
}

export interface ListUsersFilters {
  module?: ModuleName;
  role?: Role;
  status?: UserStatus;
  q?: string;
  page?: number;
  limit?: number;
}

const CRM_ROLES: Role[] = ["TEAM_LEADER", "MEMBER"];

function requireUserManager(actor: SessionUser): void {
  if (!canManageCrmUsers(actor)) throw new ApiError(403, "FORBIDDEN");
}

function normalizeMemberships(memberships: MembershipInput[]): MembershipInput[] {
  const byModule = new Map<ModuleName, Role>();
  for (const membership of memberships) {
    const existing = byModule.get(membership.module);
    if (existing && existing !== membership.role) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "memberships", message: `Module ${membership.module} is listed twice` },
      ]);
    }
    byModule.set(membership.module, membership.role);
  }
  return [...byModule.entries()].map(([module, role]) => ({ module, role }));
}

function assertActorMayGrant(
  actor: SessionUser,
  memberships: MembershipInput[],
  isDeveloper: boolean,
): void {
  if (actor.isSuperAdmin) return;

  if (isDeveloper) throw new ApiError(403, "FORBIDDEN", [{ field: "isDeveloper" }]);

  const allowed = memberships.every(
    (membership) => membership.module === "CRM" && CRM_ROLES.includes(membership.role),
  );
  if (!allowed) {
    throw new ApiError(403, "FORBIDDEN", [
      {
        field: "memberships",
        message: "A CRM admin can only grant CRM team leader or member roles",
      },
    ]);
  }
}

function targetIsAdmin(user: { isSuperAdmin: boolean; memberships: MembershipInput[] }): boolean {
  return user.isSuperAdmin || user.memberships.some((membership) => membership.role === "ADMIN");
}

/** A CRM admin cannot see or edit other admins; out-of-scope records are 404. */
function assertActorMayManageTarget(
  actor: SessionUser,
  target: { id: string; isSuperAdmin: boolean; memberships: MembershipInput[] },
): void {
  if (actor.isSuperAdmin) return;
  if (target.id === actor.id) return;
  if (targetIsAdmin(target)) throw new ApiError(404, "NOT_FOUND");
  if (!isCrmAdmin(actor)) throw new ApiError(403, "FORBIDDEN");
}

async function findTarget(id: string): Promise<UserWithRelations> {
  const user = await prisma.user.findUnique({ where: { id }, include: userInclude });
  if (!user) throw new ApiError(404, "NOT_FOUND");
  return user;
}

export async function listUsers(actor: SessionUser, filters: ListUsersFilters) {
  if (!canManageCrmUsers(actor) && !actor.isSuperAdmin) {
    // Team leaders may list only members of teams they lead.
    if (!actor.memberships.some((m) => m.module === "CRM" && m.role === "TEAM_LEADER")) {
      throw new ApiError(403, "FORBIDDEN");
    }
  }
  requireModule(actor, "CRM");

  const page = filters.page && filters.page > 0 ? filters.page : 1;
  const limit = filters.limit ? Math.min(Math.max(filters.limit, 1), 100) : 20;

  const where: import("@/generated/prisma/client").Prisma.UserWhereInput[] = [];

  if (!actor.isSuperAdmin) {
    where.push({ isSuperAdmin: false });
    if (!isCrmAdmin(actor)) {
      const teams = await prisma.team.findMany({
        where: { leaderId: actor.id },
        select: { id: true },
      });
      where.push({
        OR: [
          { id: actor.id },
          { teams: { some: { teamId: { in: teams.map((team) => team.id) } } } },
        ],
      });
    } else {
      where.push({
        OR: [
          { id: actor.id },
          {
            memberships: {
              some: { module: "CRM", role: { in: CRM_ROLES } },
            },
          },
        ],
      });
    }
  }

  if (filters.module) where.push({ memberships: { some: { module: filters.module } } });
  if (filters.role) where.push({ memberships: { some: { role: filters.role } } });
  if (filters.status) where.push({ status: filters.status });
  if (filters.q) {
    where.push({
      OR: [
        { name: { contains: filters.q, mode: "insensitive" } },
        { email: { contains: filters.q, mode: "insensitive" } },
      ],
    });
  }

  const [total, users] = await Promise.all([
    prisma.user.count({ where: { AND: where } }),
    prisma.user.findMany({
      where: { AND: where },
      include: userInclude,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: users.map(serializeUser), meta: { page, limit, total } };
}

export async function getUser(actor: SessionUser, id: string) {
  if (!actor.isSuperAdmin && !isCrmAdmin(actor)) throw new ApiError(403, "FORBIDDEN");
  const target = await findTarget(id);
  if (!actor.isSuperAdmin && targetIsAdmin(target) && target.id !== actor.id) {
    throw new ApiError(404, "NOT_FOUND");
  }
  return serializeUser(target);
}

export interface CreateUserInput {
  name: string;
  email: string;
  memberships: MembershipInput[];
  isDeveloper?: boolean;
  teamId?: string | null;
}

export async function createUser(actor: SessionUser, input: CreateUserInput) {
  requireUserManager(actor);

  const memberships = normalizeMemberships(input.memberships);
  const isDeveloper = actor.isSuperAdmin ? Boolean(input.isDeveloper) : false;
  assertActorMayGrant(actor, memberships, isDeveloper);

  const teamId = input.teamId?.trim() || null;
  if (teamId) {
    const team = await prisma.team.findUnique({ where: { id: teamId }, select: { id: true } });
    if (!team) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "teamId", message: "Choose an existing team" },
      ]);
    }
  }

  const user = await prisma.user.create({
    data: {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      status: "PENDING",
      isDeveloper,
      createdById: actor.id,
      memberships: {
        create: memberships.map((membership) => ({
          module: membership.module,
          role: membership.role,
        })),
      },
      ...(teamId ? { teams: { create: [{ teamId }] } } : {}),
    },
    include: userInclude,
  });

  let inviteSent = true;
  try {
    await sendOtp(user, "VERIFY_EMAIL");
  } catch (error) {
    inviteSent = false;
    console.error("[users] invite email failed", user.id, error);
  }

  await audit({
    actorId: actor.id,
    action: "user.create",
    entity: "User",
    entityId: user.id,
    meta: { memberships, isDeveloper, teamId, inviteSent },
  });

  return { ...serializeUser(user), inviteSent };
}

export interface UpdateUserInput {
  name?: string;
  status?: UserStatus;
}

export async function updateUser(actor: SessionUser, id: string, input: UpdateUserInput) {
  requireUserManager(actor);
  const target = await findTarget(id);
  assertActorMayManageTarget(actor, target);

  if (!actor.isSuperAdmin && target.id === actor.id && input.status === "DISABLED") {
    throw new ApiError(409, "CANNOT_DISABLE_SELF");
  }
  if (actor.id === id && input.status && input.status !== "ACTIVE") {
    throw new ApiError(409, "CANNOT_DISABLE_SELF");
  }

  let nextStatus = target.status;
  if (input.status && input.status !== target.status) {
    if (input.status === "ACTIVE") {
      if (!target.emailVerifiedAt) throw new ApiError(409, "PENDING_MUST_VERIFY");
      nextStatus = "ACTIVE";
    } else {
      nextStatus = input.status;
    }
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.status !== undefined ? { status: nextStatus } : {}),
    },
    include: userInclude,
  });

  if (nextStatus === "DISABLED" && target.status !== "DISABLED") {
    await revokeAllSessions(id);
  }

  await audit({
    actorId: actor.id,
    action: "user.update",
    entity: "User",
    entityId: id,
    meta: { nameChanged: input.name !== undefined, from: target.status, to: nextStatus },
  });

  return serializeUser(updated);
}

export async function setMemberships(actor: SessionUser, id: string, input: MembershipInput[]) {
  requireUserManager(actor);
  const target = await findTarget(id);
  assertActorMayManageTarget(actor, target);

  const memberships = normalizeMemberships(input);
  assertActorMayGrant(actor, memberships, false);

  const leadsTeams = await prisma.team.count({ where: { leaderId: id, isActive: true } });
  const keepsLeaderRole = memberships.some(
    (membership) =>
      membership.module === "CRM" &&
      (membership.role === "TEAM_LEADER" || membership.role === "ADMIN"),
  );
  if (leadsTeams > 0 && !keepsLeaderRole) {
    throw new ApiError(409, "TEAM_LEADER_IN_USE", [{ teams: leadsTeams }]);
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.moduleMembership.deleteMany({ where: { userId: id } });
    await tx.moduleMembership.createMany({
      data: memberships.map((membership) => ({
        userId: id,
        module: membership.module,
        role: membership.role,
      })),
    });
    return tx.user.findUniqueOrThrow({ where: { id }, include: userInclude });
  });

  await audit({
    actorId: actor.id,
    action: "user.memberships",
    entity: "User",
    entityId: id,
    meta: { memberships },
  });

  return serializeUser(updated);
}

export async function resendInvite(actor: SessionUser, id: string) {
  requireUserManager(actor);
  const target = await findTarget(id);
  assertActorMayManageTarget(actor, target);

  if (target.status !== "PENDING") throw new ApiError(409, "NOT_PENDING");

  await sendOtp(target, "VERIFY_EMAIL");

  await audit({
    actorId: actor.id,
    action: "user.resend_invite",
    entity: "User",
    entityId: id,
  });

  return { ok: true };
}
