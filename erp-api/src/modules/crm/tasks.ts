import type { Prisma } from "@/generated/prisma/client";
import type { Priority, TaskStatus } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { emailScope, isCrmAdmin, isCrmMember, isCrmTeamLeader, taskScope } from "@/lib/rbac";
import { requireCrm, requireCrmStaff } from "./policy";
import { serializeTask, taskInclude } from "./serializer";

export interface TaskListFilters {
  status?: TaskStatus;
  assigneeId?: string;
  q?: string;
  page?: number;
  limit?: number;
  sort?: string;
  order?: "asc" | "desc";
}

export async function listTasks(actor: SessionUser, filters: TaskListFilters) {
  requireCrm(actor);

  const page = filters.page && filters.page > 0 ? filters.page : 1;
  const limit = filters.limit ? Math.min(Math.max(filters.limit, 1), 100) : 20;

  const conditions: Prisma.TaskWhereInput[] = [taskScope(actor)];
  if (filters.status) conditions.push({ status: filters.status });
  if (filters.assigneeId) conditions.push({ assigneeId: filters.assigneeId });
  if (filters.q) {
    conditions.push({
      OR: [
        { title: { contains: filters.q, mode: "insensitive" } },
        { description: { contains: filters.q, mode: "insensitive" } },
      ],
    });
  }

  const order = filters.order ?? "desc";
  const orderBy: Prisma.TaskOrderByWithRelationInput[] = filters.sort
    ? [{ [filters.sort]: order } as Prisma.TaskOrderByWithRelationInput]
    : [{ createdAt: "desc" }];

  const [total, tasks] = await Promise.all([
    prisma.task.count({ where: { AND: conditions } }),
    prisma.task.findMany({
      where: { AND: conditions },
      include: taskInclude,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: tasks.map(serializeTask), meta: { page, limit, total } };
}

async function findTaskForActor(actor: SessionUser, id: string) {
  const task = await prisma.task.findUnique({
    where: { id },
    include: { ...taskInclude, team: { select: { id: true, name: true, leaderId: true } } },
  });
  if (!task) throw new ApiError(404, "NOT_FOUND");

  const allowed =
    actor.isSuperAdmin ||
    isCrmAdmin(actor) ||
    (isCrmTeamLeader(actor) &&
      (task.team?.leaderId === actor.id || task.assigneeId === actor.id)) ||
    (isCrmMember(actor) && task.assigneeId === actor.id);

  if (!allowed) throw new ApiError(404, "NOT_FOUND");
  return task;
}

async function assertAssignee(assigneeId: string, teamId: string | null) {
  const assignee = await prisma.user.findFirst({
    where: {
      id: assigneeId,
      status: "ACTIVE",
      memberships: { some: { module: "CRM" } },
    },
    select: { id: true },
  });
  if (!assignee) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "assigneeId", message: "Assignee must be an active CRM user" },
    ]);
  }

  if (teamId) {
    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: assigneeId } },
      select: { teamId: true },
    });
    if (!membership) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "assigneeId", message: "Choose a member of the task's team" },
      ]);
    }
  }
}

async function resolveTeamForNewTask(
  actor: SessionUser,
  assigneeId: string,
  emailId: string | undefined,
  requestedTeamId: string | undefined,
): Promise<string | null> {
  let emailTeamId: string | null = null;
  let emailDepartment: "SALES" | "PURCHASE" | null = null;

  if (emailId) {
    const email = await prisma.email.findFirst({
      where: { AND: [{ id: emailId }, emailScope(actor)] },
      select: { teamId: true, department: true },
    });
    if (!email) throw new ApiError(404, "NOT_FOUND");
    emailTeamId = email.teamId;
    emailDepartment = email.department;
  }

  if (emailTeamId && requestedTeamId && emailTeamId !== requestedTeamId) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "teamId", message: "Task team must match the linked email's team" },
    ]);
  }

  const candidateTeamId = emailTeamId ?? requestedTeamId;
  if (candidateTeamId) {
    const team = await prisma.team.findFirst({
      where: { id: candidateTeamId, isActive: true },
      select: { id: true, department: true, leaderId: true },
    });
    if (!team) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "teamId", message: "Choose an active team" },
      ]);
    }
    if (isCrmTeamLeader(actor) && !isCrmAdmin(actor) && team.leaderId !== actor.id) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "teamId", message: "Choose one of your teams" },
      ]);
    }
    if (emailDepartment && team.department !== emailDepartment) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "teamId", message: "Team department must match the linked email" },
      ]);
    }
    return team.id;
  }

  if (isCrmTeamLeader(actor) && !isCrmAdmin(actor)) {
    const team = await prisma.team.findFirst({
      where: {
        leaderId: actor.id,
        isActive: true,
        members: { some: { userId: assigneeId } },
      },
      select: { id: true },
    });
    if (!team) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "assigneeId", message: "Assignee must be a member of one of your teams" },
      ]);
    }
    return team.id;
  }

  const membership = await prisma.teamMember.findFirst({
    where: { userId: assigneeId, team: { isActive: true } },
    select: { teamId: true },
  });
  return membership?.teamId ?? null;
}

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  assigneeId: string;
  dueAt?: string | null;
  priority?: Priority;
  emailId?: string | null;
  teamId?: string | null;
}

export async function createTask(actor: SessionUser, input: CreateTaskInput) {
  requireCrmStaff(actor);

  const teamId = await resolveTeamForNewTask(
    actor,
    input.assigneeId,
    input.emailId ?? undefined,
    input.teamId ?? undefined,
  );
  await assertAssignee(input.assigneeId, teamId);

  const task = await prisma.task.create({
    data: {
      title: input.title.trim(),
      description: input.description?.trim() || null,
      assigneeId: input.assigneeId,
      createdById: actor.id,
      teamId,
      emailId: input.emailId ?? null,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      priority: input.priority ?? "MEDIUM",
    },
    include: taskInclude,
  });

  await audit({
    actorId: actor.id,
    action: "task.create",
    entity: "Task",
    entityId: task.id,
    meta: { assigneeId: task.assigneeId, teamId: task.teamId },
  });

  return serializeTask(task);
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: Priority;
  dueAt?: string | null;
  assigneeId?: string;
}

export async function updateTask(actor: SessionUser, id: string, input: UpdateTaskInput) {
  requireCrm(actor);
  const task = await findTaskForActor(actor, id);

  // `validate()` returns matched params alongside body fields, so read the
  // editable fields explicitly instead of inspecting the whole input object.
  const {
    title: nextTitle,
    description: nextDescription,
    status: nextStatus,
    priority: nextPriority,
    dueAt: nextDueAt,
    assigneeId: nextAssigneeId,
  } = input;

  if (
    isCrmMember(actor) &&
    !isCrmAdmin(actor) &&
    !isCrmTeamLeader(actor) &&
    (nextTitle !== undefined ||
      nextDescription !== undefined ||
      nextPriority !== undefined ||
      nextDueAt !== undefined ||
      nextAssigneeId !== undefined)
  ) {
    throw new ApiError(403, "FORBIDDEN", [{ message: "Members can only change a task's status" }]);
  }

  let nextTeamId: string | null | undefined;
  if (nextAssigneeId && nextAssigneeId !== task.assigneeId) {
    requireCrmStaff(actor);
    if (task.teamId) {
      nextTeamId = task.teamId;
    } else {
      const membership = await prisma.teamMember.findFirst({
        where: { userId: nextAssigneeId, team: { isActive: true } },
        select: { teamId: true },
      });
      nextTeamId = membership?.teamId ?? null;
    }
    await assertAssignee(nextAssigneeId, nextTeamId ?? null);
  }

  const changedFields = [
    ...(nextTitle !== undefined ? ["title"] : []),
    ...(nextDescription !== undefined ? ["description"] : []),
    ...(nextStatus !== undefined ? ["status"] : []),
    ...(nextPriority !== undefined ? ["priority"] : []),
    ...(nextDueAt !== undefined ? ["dueAt"] : []),
    ...(nextAssigneeId !== undefined ? ["assigneeId"] : []),
  ];

  const updated = await prisma.task.update({
    where: { id },
    data: {
      ...(nextTitle !== undefined ? { title: nextTitle.trim() } : {}),
      ...(nextDescription !== undefined ? { description: nextDescription?.trim() || null } : {}),
      ...(nextStatus !== undefined ? { status: nextStatus } : {}),
      ...(nextPriority !== undefined ? { priority: nextPriority } : {}),
      ...(nextDueAt !== undefined ? { dueAt: nextDueAt ? new Date(nextDueAt) : null } : {}),
      ...(nextAssigneeId !== undefined ? { assigneeId: nextAssigneeId } : {}),
      ...(nextTeamId !== undefined ? { teamId: nextTeamId } : {}),
    },
    include: taskInclude,
  });

  await audit({
    actorId: actor.id,
    action: "task.update",
    entity: "Task",
    entityId: id,
    meta: { fields: changedFields },
  });

  return serializeTask(updated);
}

export async function deleteTask(actor: SessionUser, id: string) {
  requireCrmStaff(actor);
  await findTaskForActor(actor, id);

  await prisma.task.delete({ where: { id } });

  await audit({
    actorId: actor.id,
    action: "task.delete",
    entity: "Task",
    entityId: id,
  });

  return { ok: true };
}
