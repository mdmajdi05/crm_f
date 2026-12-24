import type { Prisma } from "@/generated/prisma/client";

export const userInclude = {
  memberships: { select: { module: true, role: true } },
  teams: { select: { teamId: true } },
  ledTeams: { select: { id: true } },
} satisfies Prisma.UserInclude;

export type UserWithRelations = Prisma.UserGetPayload<{ include: typeof userInclude }>;

export function serializeUser(user: UserWithRelations) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    isSuperAdmin: user.isSuperAdmin,
    isDeveloper: user.isDeveloper,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    memberships: user.memberships,
    teams: user.teams.map((team) => ({ teamId: team.teamId })),
    teamIds: user.teams.map((team) => team.teamId),
    ledTeams: user.ledTeams.map((team) => ({ id: team.id })),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
