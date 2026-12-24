import type { Department } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { isCrmAdmin, isCrmTeamLeader, teamScope } from "@/lib/rbac";
import { assertCanManageTeam, requireCrmAdmin, requireCrmStaff } from "./policy";
import { serializeTeam, teamInclude } from "./serializer";

/** Emails that still need work: everything in the team except spam. */
function openEmailWhere(teamId: string) {
  return { teamId, label: { not: "SPAM" as const } };
}

async function findTeamOr404(id: string) {
  const team = await prisma.team.findUnique({ where: { id }, include: teamInclude });
  if (!team) throw new ApiError(404, "NOT_FOUND");
  return team;
}

async function assertValidLeader(leaderId: string): Promise<void> {
  const leader = await prisma.user.findFirst({
    where: {
      id: leaderId,
      status: "ACTIVE",
      memberships: { some: { module: "CRM", role: { in: ["TEAM_LEADER", "ADMIN"] } } },
    },
    select: { id: true },
  });
  if (!leader) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "leaderId", message: "Team leader must be an active CRM team leader or admin" },
    ]);
  }
}

export interface ListTeamsFilters {
  department?: Department;
}

export async function listTeams(actor: SessionUser, filters: ListTeamsFilters) {
  requireCrmStaff(actor);

  const teams = await prisma.team.findMany({
    where: {
      AND: [teamScope(actor), filters.department ? { department: filters.department } : {}],
    },
    include: teamInclude,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  return teams.map((team) => serializeTeam(team));
}

export async function getTeam(actor: SessionUser, id: string) {
  requireCrmStaff(actor);
  const team = await findTeamOr404(id);

  const isOwner = actor.isSuperAdmin || (isCrmAdmin(actor) && team.adminId === actor.id);
  const isLeader = isCrmTeamLeader(actor) && team.leaderId === actor.id;
  if (!isOwner && !isLeader) {
    if (isCrmAdmin(actor)) {
      // CRM admins may read every team but only manage their own.
    } else {
      throw new ApiError(404, "NOT_FOUND");
    }
  }

  const [openEmails, openTasks] = await Promise.all([
    prisma.email.count({ where: openEmailWhere(id) }),
    prisma.task.count({ where: { teamId: id, status: { not: "DONE" } } }),
  ]);

  return serializeTeam(team, { openEmails, openTasks });
}

export interface CreateTeamInput {
  name: string;
  department: Department;
  leaderId: string;
}

export async function createTeam(actor: SessionUser, input: CreateTeamInput) {
  requireCrmAdmin(actor);
  await assertValidLeader(input.leaderId);

  const team = await prisma.team.create({
    data: {
      name: input.name.trim(),
      department: input.department,
      leaderId: input.leaderId,
      adminId: actor.id,
    },
    include: teamInclude,
  });

  await audit({
    actorId: actor.id,
    action: "team.create",
    entity: "Team",
    entityId: team.id,
    meta: { department: team.department },
  });

  return serializeTeam(team);
}

export interface UpdateTeamInput {
  name?: string;
  leaderId?: string;
  isActive?: boolean;
}

export async function updateTeam(actor: SessionUser, id: string, input: UpdateTeamInput) {
  requireCrmAdmin(actor);
  const team = await findTeamOr404(id);
  assertCanManageTeam(actor, team);

  if (input.leaderId !== undefined) await assertValidLeader(input.leaderId);

  if (input.isActive === false && team.isActive) {
    const [openEmails, openTasks] = await Promise.all([
      prisma.email.count({ where: openEmailWhere(id) }),
      prisma.task.count({ where: { teamId: id, status: { not: "DONE" } } }),
    ]);
    if (openEmails > 0) {
      throw new ApiError(
        409,
        "TEAM_HAS_OPEN_EMAILS",
        [{ openEmails }],
        `This team still has ${openEmails} open email${openEmails === 1 ? "" : "s"}. Reassign or label them as spam before deactivating.`,
      );
    }
    if (openTasks > 0) {
      throw new ApiError(
        409,
        "TEAM_HAS_OPEN_TASKS",
        [{ openTasks }],
        `This team still has ${openTasks} open task${openTasks === 1 ? "" : "s"}. Complete or reassign them before deactivating.`,
      );
    }
  }

  const leaderChanged = input.leaderId !== undefined && input.leaderId !== team.leaderId;

  const updated = await prisma.$transaction(async (tx) => {
    if (leaderChanged) {
      // Emails owned by the outgoing leader leave their personal queue so
      // the incoming leader (or an admin) can triage them.
      await tx.email.updateMany({
        where: { teamId: id, assigneeId: team.leaderId },
        data: { assigneeId: null },
      });
    }
    return tx.team.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.leaderId !== undefined ? { leaderId: input.leaderId } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: teamInclude,
    });
  });

  await audit({
    actorId: actor.id,
    action: "team.update",
    entity: "Team",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });

  return serializeTeam(updated);
}

/** DELETE deactivates a team; it refuses while open emails remain. */
export async function deactivateTeam(actor: SessionUser, id: string) {
  requireCrmAdmin(actor);
  const team = await findTeamOr404(id);
  assertCanManageTeam(actor, team);

  const [openEmails, openTasks] = await Promise.all([
    prisma.email.count({ where: openEmailWhere(id) }),
    prisma.task.count({ where: { teamId: id, status: { not: "DONE" } } }),
  ]);
  if (openEmails > 0) {
    throw new ApiError(
      409,
      "TEAM_HAS_OPEN_EMAILS",
      [{ openEmails }],
      `This team still has ${openEmails} open email${openEmails === 1 ? "" : "s"}. Reassign or label them as spam before deactivating.`,
    );
  }
  if (openTasks > 0) {
    throw new ApiError(
      409,
      "TEAM_HAS_OPEN_TASKS",
      [{ openTasks }],
      `This team still has ${openTasks} open task${openTasks === 1 ? "" : "s"}. Complete or reassign them before deactivating.`,
    );
  }

  const updated = await prisma.team.update({
    where: { id },
    data: { isActive: false },
    include: teamInclude,
  });

  await audit({
    actorId: actor.id,
    action: "team.deactivate",
    entity: "Team",
    entityId: id,
  });

  return serializeTeam(updated);
}

export async function addTeamMembers(actor: SessionUser, id: string, userIds: string[]) {
  requireCrmAdmin(actor);
  const team = await findTeamOr404(id);
  assertCanManageTeam(actor, team, { requireActive: true });

  const unique = [...new Set(userIds)];
  const users = await prisma.user.findMany({
    where: {
      id: { in: unique },
      status: "ACTIVE",
      memberships: { some: { module: "CRM", role: "MEMBER" } },
    },
    select: { id: true },
  });

  const valid = new Set(users.map((user) => user.id));
  const invalid = unique.filter((userId) => !valid.has(userId));
  if (invalid.length > 0) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "userIds", message: "Only active CRM members can join a team", invalid },
    ]);
  }

  await prisma.teamMember.createMany({
    data: unique.map((userId) => ({ teamId: id, userId })),
    skipDuplicates: true,
  });

  await audit({
    actorId: actor.id,
    action: "team.members.add",
    entity: "Team",
    entityId: id,
    meta: { userIds: unique },
  });

  return serializeTeam(await findTeamOr404(id));
}

export async function removeTeamMember(actor: SessionUser, id: string, userId: string) {
  requireCrmAdmin(actor);
  const team = await findTeamOr404(id);
  assertCanManageTeam(actor, team);

  const membership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId: id, userId } },
  });
  if (!membership) throw new ApiError(404, "NOT_FOUND");

  const openTasks = await prisma.task.count({
    where: { teamId: id, assigneeId: userId, status: { not: "DONE" } },
  });
  if (openTasks > 0) {
    throw new ApiError(
      409,
      "MEMBER_HAS_OPEN_TASKS",
      [{ openTasks }],
      `This member still has ${openTasks} open task${openTasks === 1 ? "" : "s"} in this team. Reassign them before removing the member.`,
    );
  }

  await prisma.$transaction([
    prisma.teamMember.delete({ where: { teamId_userId: { teamId: id, userId } } }),
    // Emails assigned to the removed member return to the team's unassigned queue.
    prisma.email.updateMany({
      where: { teamId: id, assigneeId: userId },
      data: { assigneeId: null },
    }),
  ]);

  await audit({
    actorId: actor.id,
    action: "team.members.remove",
    entity: "Team",
    entityId: id,
    meta: { userId },
  });

  return serializeTeam(await findTeamOr404(id));
}
