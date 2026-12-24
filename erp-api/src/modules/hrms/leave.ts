import type {
  HrLeaveRequestStatus,
  HrLeaveType as HrLeaveTypeModel,
  Prisma,
} from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import {
  actorEmployee,
  assertEmployeeAccess,
  requireHrms,
  requireHrmsAdmin,
  requireHrmsApprover,
  visibleEmployeeIds,
} from "./policy";
import { blankToNull, eachDate, inclusiveDays, parseDateOnly, round2, yearOf } from "./utils";

/* ------------------------------- Leave types -------------------------------- */

export async function listLeaveTypes(actor: SessionUser, includeInactive = false) {
  requireHrms(actor);
  const types = await prisma.hrLeaveType.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
  return types.map(serializeLeaveType);
}

export function serializeLeaveType(type: HrLeaveTypeModel) {
  return {
    id: type.id,
    code: type.code,
    name: type.name,
    annualQuota: type.annualQuota,
    carryForwardMax: type.carryForwardMax,
    maxConsecutiveDays: type.maxConsecutiveDays,
    requiresDocument: type.requiresDocument,
    isPaid: type.isPaid,
    isActive: type.isActive,
    createdAt: type.createdAt,
    updatedAt: type.updatedAt,
  };
}

export interface LeaveTypeInput {
  code: string;
  name: string;
  annualQuota: number;
  carryForwardMax?: number;
  maxConsecutiveDays?: number | null;
  requiresDocument?: boolean;
  isPaid?: boolean;
}

export async function createLeaveType(actor: SessionUser, input: LeaveTypeInput) {
  requireHrmsAdmin(actor);
  const type = await prisma.hrLeaveType.create({
    data: {
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      annualQuota: input.annualQuota,
      carryForwardMax: input.carryForwardMax ?? 0,
      maxConsecutiveDays: input.maxConsecutiveDays ?? null,
      requiresDocument: input.requiresDocument ?? false,
      isPaid: input.isPaid ?? true,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.leaveType.create",
    entity: "HrLeaveType",
    entityId: type.id,
    meta: { code: type.code },
  });
  return serializeLeaveType(type);
}

export async function updateLeaveType(
  actor: SessionUser,
  id: string,
  input: Partial<LeaveTypeInput> & { isActive?: boolean },
) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrLeaveType.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  const type = await prisma.hrLeaveType.update({
    where: { id },
    data: {
      name: input.name?.trim(),
      annualQuota: input.annualQuota,
      carryForwardMax: input.carryForwardMax,
      maxConsecutiveDays:
        input.maxConsecutiveDays !== undefined ? input.maxConsecutiveDays : undefined,
      requiresDocument: input.requiresDocument,
      isPaid: input.isPaid,
      isActive: input.isActive,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.leaveType.update",
    entity: "HrLeaveType",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });
  return serializeLeaveType(type);
}

/* --------------------------------- Holidays --------------------------------- */

export async function listHolidays(
  actor: SessionUser,
  filters: { year?: number; location?: string },
) {
  requireHrms(actor);
  const where: Prisma.HrHolidayWhereInput = {};
  if (filters.year) {
    where.date = {
      gte: new Date(Date.UTC(filters.year, 0, 1)),
      lt: new Date(Date.UTC(filters.year + 1, 0, 1)),
    };
  }
  if (filters.location) where.location = filters.location;
  const holidays = await prisma.hrHoliday.findMany({
    where,
    orderBy: [{ date: "asc" }],
  });
  return holidays.map((h) => ({
    id: h.id,
    name: h.name,
    date: h.date,
    location: h.location,
    createdAt: h.createdAt,
  }));
}

export async function createHoliday(
  actor: SessionUser,
  input: { name: string; date: string; location?: string },
) {
  requireHrmsAdmin(actor);
  const date = parseDateOnly(input.date, "date");
  const holiday = await prisma.hrHoliday.create({
    data: {
      name: input.name.trim(),
      date,
      location: input.location?.trim() || "ALL",
      createdById: actor.id,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.holiday.create",
    entity: "HrHoliday",
    entityId: holiday.id,
    meta: { date: input.date, location: holiday.location },
  });
  return holiday;
}

export async function deleteHoliday(actor: SessionUser, id: string) {
  requireHrmsAdmin(actor);
  const holiday = await prisma.hrHoliday.findUnique({ where: { id } });
  if (!holiday) throw new ApiError(404, "NOT_FOUND");
  await prisma.hrHoliday.delete({ where: { id } });
  await audit({
    actorId: actor.id,
    action: "hrms.holiday.delete",
    entity: "HrHoliday",
    entityId: id,
  });
  return { id };
}

/* --------------------------------- Balances --------------------------------- */

/**
 * Ensures every active leave type has a balance row for the employee and year.
 * Carry-forward is seeded from the previous year's unused entitlement, capped by
 * the leave type's carryForwardMax.
 */
export async function ensureLeaveBalances(employeeId: string, year: number): Promise<void> {
  const types = await prisma.hrLeaveType.findMany({ where: { isActive: true } });
  for (const type of types) {
    const existing = await prisma.hrLeaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: type.id, year } },
      select: { id: true },
    });
    if (existing) continue;

    let carriedForward = 0;
    if (type.carryForwardMax > 0) {
      const prior = await prisma.hrLeaveBalance.findUnique({
        where: {
          employeeId_leaveTypeId_year: { employeeId, leaveTypeId: type.id, year: year - 1 },
        },
      });
      if (prior) {
        const unused = prior.entitled + prior.carriedForward + prior.adjusted - prior.used;
        carriedForward = round2(Math.max(0, Math.min(unused, type.carryForwardMax)));
      }
    }

    await prisma.hrLeaveBalance.upsert({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: type.id, year } },
      create: {
        employeeId,
        leaveTypeId: type.id,
        year,
        entitled: type.annualQuota,
        carriedForward,
      },
      update: {},
    });
  }
}

function serializeBalance(
  row: Prisma.HrLeaveBalanceGetPayload<{
    include: {
      employee: { select: { id: true; firstName: true; lastName: true; employeeCode: true } };
      leaveType: { select: { id: true; name: true; code: true; isPaid: true } };
    };
  }>,
) {
  const available = round2(row.entitled + row.carriedForward + row.adjusted - row.used);
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeName: `${row.employee.firstName} ${row.employee.lastName}`,
    employeeCode: row.employee.employeeCode,
    leaveTypeId: row.leaveTypeId,
    leaveTypeName: row.leaveType.name,
    leaveTypeCode: row.leaveType.code,
    isPaid: row.leaveType.isPaid,
    year: row.year,
    entitled: row.entitled,
    carriedForward: row.carriedForward,
    adjusted: row.adjusted,
    used: row.used,
    available,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const balanceInclude = {
  employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
  leaveType: { select: { id: true, name: true, code: true, isPaid: true } },
} satisfies Prisma.HrLeaveBalanceInclude;

export async function listBalances(
  actor: SessionUser,
  filters: {
    employeeId?: string;
    leaveTypeId?: string;
    year?: number;
    page?: number;
    limit?: number;
  },
) {
  requireHrms(actor);
  const scope = await visibleEmployeeIds(actor);
  if (scope !== "ALL" && scope.length === 0) {
    return { items: [], meta: { page: filters.page ?? 1, limit: filters.limit ?? 20, total: 0 } };
  }
  if (filters.employeeId) await assertEmployeeAccess(actor, filters.employeeId);

  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const year = filters.year ?? new Date().getUTCFullYear();

  if (filters.employeeId) await ensureLeaveBalances(filters.employeeId, year);

  const where: Prisma.HrLeaveBalanceWhereInput = {
    year,
    ...(scope === "ALL" ? {} : { employeeId: { in: scope } }),
    ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
    ...(filters.leaveTypeId ? { leaveTypeId: filters.leaveTypeId } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.hrLeaveBalance.findMany({
      where,
      include: balanceInclude,
      orderBy: [{ employee: { firstName: "asc" } }, { leaveType: { name: "asc" } }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.hrLeaveBalance.count({ where }),
  ]);
  return { items: rows.map(serializeBalance), meta: { page, limit, total } };
}

export async function adjustBalance(
  actor: SessionUser,
  input: {
    employeeId: string;
    leaveTypeId: string;
    year: number;
    entitled?: number;
    carriedForward?: number;
    adjusted?: number;
    used?: number;
  },
) {
  requireHrmsAdmin(actor);
  const [employee, leaveType] = await Promise.all([
    prisma.hrEmployee.findFirst({
      where: { id: input.employeeId, deletedAt: null },
      select: { id: true },
    }),
    prisma.hrLeaveType.findUnique({ where: { id: input.leaveTypeId }, select: { id: true } }),
  ]);
  if (!employee) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "employeeId", message: "Employee was not found" },
    ]);
  }
  if (!leaveType) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "leaveTypeId", message: "Leave type was not found" },
    ]);
  }

  const row = await prisma.hrLeaveBalance.upsert({
    where: {
      employeeId_leaveTypeId_year: {
        employeeId: input.employeeId,
        leaveTypeId: input.leaveTypeId,
        year: input.year,
      },
    },
    create: {
      employeeId: input.employeeId,
      leaveTypeId: input.leaveTypeId,
      year: input.year,
      entitled: input.entitled ?? 0,
      carriedForward: input.carriedForward ?? 0,
      adjusted: input.adjusted ?? 0,
      used: input.used ?? 0,
    },
    update: {
      entitled: input.entitled,
      carriedForward: input.carriedForward,
      adjusted: input.adjusted,
      used: input.used,
    },
    include: balanceInclude,
  });
  await audit({
    actorId: actor.id,
    action: "hrms.leaveBalance.adjust",
    entity: "HrLeaveBalance",
    entityId: row.id,
    meta: { employeeId: input.employeeId, year: input.year, leaveTypeId: input.leaveTypeId },
  });
  return serializeBalance(row);
}

/* ------------------------------ Leave requests ------------------------------ */

const requestInclude = {
  employee: {
    select: { id: true, firstName: true, lastName: true, employeeCode: true, managerId: true },
  },
  leaveType: { select: { id: true, name: true, code: true, isPaid: true, requiresDocument: true } },
  approvals: { orderBy: { level: "asc" } },
} satisfies Prisma.HrLeaveRequestInclude;

type RequestRow = Prisma.HrLeaveRequestGetPayload<{ include: typeof requestInclude }>;

function serializeRequest(row: RequestRow, approverNames?: Map<string, string>) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeName: `${row.employee.firstName} ${row.employee.lastName}`,
    employeeCode: row.employee.employeeCode,
    leaveTypeId: row.leaveTypeId,
    leaveTypeName: row.leaveType.name,
    leaveTypeCode: row.leaveType.code,
    isPaid: row.leaveType.isPaid,
    startDate: row.startDate,
    endDate: row.endDate,
    days: row.days,
    reason: row.reason,
    status: row.status,
    currentLevel: row.currentLevel,
    totalLevels: row.totalLevels,
    createdById: row.createdById,
    cancelledAt: row.cancelledAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    approvals: row.approvals.map((a) => ({
      id: a.id,
      level: a.level,
      approverId: a.approverId,
      approverName: a.approverId ? (approverNames?.get(a.approverId) ?? null) : null,
      decision: a.decision,
      comment: a.comment,
      decidedAt: a.decidedAt,
    })),
  };
}

async function userNamesFor(ids: Array<string | null>): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map();
  const users = await prisma.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, name: true },
  });
  return new Map(users.map((u) => [u.id, u.name]));
}

export interface LeaveRequestListFilters {
  status?: HrLeaveRequestStatus;
  employeeId?: string;
  leaveTypeId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export async function listLeaveRequests(actor: SessionUser, filters: LeaveRequestListFilters) {
  requireHrms(actor);
  const scope = await visibleEmployeeIds(actor);
  if (scope !== "ALL" && scope.length === 0) {
    return { items: [], meta: { page: filters.page ?? 1, limit: filters.limit ?? 20, total: 0 } };
  }
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const from = filters.from ? parseDateOnly(filters.from, "from") : undefined;
  const to = filters.to ? parseDateOnly(filters.to, "to") : undefined;

  const where: Prisma.HrLeaveRequestWhereInput = {
    ...(scope === "ALL" ? {} : { employeeId: { in: scope } }),
    ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
    ...(filters.leaveTypeId ? { leaveTypeId: filters.leaveTypeId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(from || to
      ? {
          AND: [
            ...(to ? [{ startDate: { lte: to } }] : []),
            ...(from ? [{ endDate: { gte: from } }] : []),
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.hrLeaveRequest.findMany({
      where,
      include: requestInclude,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.hrLeaveRequest.count({ where }),
  ]);

  const names = await userNamesFor(rows.flatMap((r) => r.approvals.map((a) => a.approverId)));
  return {
    items: rows.map((row) => serializeRequest(row, names)),
    meta: { page, limit, total },
  };
}

export interface CreateLeaveRequestInput {
  employeeId?: string | null;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  days?: number;
  reason?: string | null;
}

export async function createLeaveRequest(actor: SessionUser, input: CreateLeaveRequestInput) {
  requireHrms(actor);
  const own = await actorEmployee(actor);
  const isAdmin =
    actor.isSuperAdmin || actor.memberships.some((m) => m.module === "HRMS" && m.role === "ADMIN");
  const employeeId = input.employeeId || own?.id;
  if (!employeeId) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "employeeId", message: "No employee record is linked to your account" },
    ]);
  }
  if (!isAdmin && own?.id !== employeeId) {
    throw new ApiError(403, "FORBIDDEN");
  }
  await assertEmployeeAccess(actor, employeeId);

  const employee = await prisma.hrEmployee.findFirst({
    where: { id: employeeId, deletedAt: null },
    select: { id: true, status: true, managerId: true, userId: true },
  });
  if (!employee) throw new ApiError(404, "NOT_FOUND");
  if (["EXITED", "DRAFT", "SUSPENDED"].includes(employee.status)) {
    throw new ApiError(409, "EMPLOYEE_NOT_ELIGIBLE", [
      { status: employee.status, message: "Leave cannot be requested for this employee status" },
    ]);
  }

  const leaveType = await prisma.hrLeaveType.findUnique({ where: { id: input.leaveTypeId } });
  if (!leaveType?.isActive) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "leaveTypeId", message: "Leave type was not found or is inactive" },
    ]);
  }

  const start = parseDateOnly(input.startDate, "startDate");
  const end = parseDateOnly(input.endDate, "endDate");
  const errors: Array<{ field: string; message: string }> = [];
  if (end.getTime() < start.getTime()) {
    errors.push({ field: "endDate", message: "End date must be on or after the start date" });
  }
  const spanDays = inclusiveDays(start, end);
  if (leaveType.maxConsecutiveDays && spanDays > leaveType.maxConsecutiveDays) {
    errors.push({
      field: "endDate",
      message: `${leaveType.name} cannot exceed ${leaveType.maxConsecutiveDays} consecutive days`,
    });
  }
  const days = round2(input.days ?? spanDays);
  if (days <= 0 || days > spanDays) {
    errors.push({ field: "days", message: `Days must be between 0.5 and ${spanDays}` });
  }
  if (errors.length > 0) throw new ApiError(422, "VALIDATION_ERROR", errors);

  const overlap = await prisma.hrLeaveRequest.findFirst({
    where: {
      employeeId,
      status: { in: ["PENDING", "APPROVED"] },
      startDate: { lte: end },
      endDate: { gte: start },
    },
    select: { id: true, status: true },
  });
  if (overlap) {
    throw new ApiError(409, "LEAVE_OVERLAP", [
      {
        message: "An existing pending or approved request overlaps these dates",
        conflictId: overlap.id,
      },
    ]);
  }

  const year = yearOf(start);
  if (leaveType.isPaid) {
    await ensureLeaveBalances(employeeId, year);
    const balance = await prisma.hrLeaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: leaveType.id, year } },
    });
    const available = balance
      ? round2(balance.entitled + balance.carriedForward + balance.adjusted - balance.used)
      : 0;
    if (days > available) {
      throw new ApiError(422, "INSUFFICIENT_BALANCE", [
        { field: "days", message: `Only ${available} day(s) of ${leaveType.name} are available` },
      ]);
    }
  }

  // Level 1 is the reporting manager; level 2 is an HR admin when a manager exists.
  const manager = employee.managerId
    ? await prisma.hrEmployee.findUnique({
        where: { id: employee.managerId },
        select: { userId: true },
      })
    : null;
  const totalLevels = employee.managerId ? 2 : 1;

  const created = await prisma.$transaction(async (tx) => {
    const request = await tx.hrLeaveRequest.create({
      data: {
        employeeId,
        leaveTypeId: leaveType.id,
        startDate: start,
        endDate: end,
        days,
        reason: blankToNull(input.reason) ?? null,
        status: "PENDING",
        currentLevel: 1,
        totalLevels,
        createdById: actor.id,
      },
    });
    for (let level = 1; level <= totalLevels; level += 1) {
      await tx.hrLeaveApproval.create({
        data: {
          requestId: request.id,
          level,
          approverId: level === 1 ? (manager?.userId ?? null) : null,
        },
      });
    }
    return tx.hrLeaveRequest.findUniqueOrThrow({
      where: { id: request.id },
      include: requestInclude,
    });
  });

  await audit({
    actorId: actor.id,
    action: "hrms.leave.request",
    entity: "HrLeaveRequest",
    entityId: created.id,
    meta: { employeeId, leaveTypeCode: leaveType.code, days, totalLevels },
  });

  const names = await userNamesFor(created.approvals.map((a) => a.approverId));
  return serializeRequest(created, names);
}

export async function decideLeaveRequest(
  actor: SessionUser,
  id: string,
  input: { decision: "APPROVED" | "REJECTED"; comment?: string | null },
) {
  requireHrmsApprover(actor);
  const request = await prisma.hrLeaveRequest.findUnique({
    where: { id },
    include: { approvals: { orderBy: { level: "asc" } }, leaveType: true },
  });
  if (!request) throw new ApiError(404, "NOT_FOUND");
  if (request.status !== "PENDING") {
    throw new ApiError(409, "INVALID_TRANSITION", [
      { status: request.status, message: "Only pending requests can be decided" },
    ]);
  }

  const isAdmin =
    actor.isSuperAdmin || actor.memberships.some((m) => m.module === "HRMS" && m.role === "ADMIN");
  const approval = request.approvals.find((a) => a.level === request.currentLevel);
  if (!approval) throw new ApiError(409, "INVALID_APPROVAL_STATE");

  if (!isAdmin) {
    const scope = await visibleEmployeeIds(actor);
    const inScope = scope === "ALL" || scope.includes(request.employeeId);
    const assignedToActor = approval.approverId === actor.id;
    if (!inScope || (!assignedToActor && approval.approverId !== null)) {
      throw new ApiError(403, "FORBIDDEN");
    }
  }

  const isFinal = input.decision === "APPROVED" && request.currentLevel >= request.totalLevels;

  await prisma.$transaction(async (tx) => {
    await tx.hrLeaveApproval.update({
      where: { id: approval.id },
      data: {
        decision: input.decision,
        comment: blankToNull(input.comment) ?? null,
        decidedAt: new Date(),
        approverId: approval.approverId ?? actor.id,
      },
    });
    if (input.decision === "REJECTED") {
      await tx.hrLeaveRequest.update({
        where: { id },
        data: { status: "REJECTED" },
      });
      return;
    }
    if (!isFinal) {
      await tx.hrLeaveRequest.update({
        where: { id },
        data: { currentLevel: request.currentLevel + 1 },
      });
      return;
    }

    await tx.hrLeaveRequest.update({ where: { id }, data: { status: "APPROVED" } });

    const year = yearOf(request.startDate);
    if (request.leaveType.isPaid) {
      await tx.hrLeaveBalance.updateMany({
        where: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, year },
        data: { used: { increment: request.days } },
      });
    }
    for (const date of eachDate(request.startDate, request.endDate)) {
      await tx.hrAttendance.upsert({
        where: { employeeId_date: { employeeId: request.employeeId, date } },
        create: {
          employeeId: request.employeeId,
          date,
          status: "ON_LEAVE",
          source: "MANUAL",
          note: `Leave request ${request.id}`,
          recordedById: actor.id,
        },
        update: {
          status: "ON_LEAVE",
          source: "MANUAL",
          note: `Leave request ${request.id}`,
          recordedById: actor.id,
        },
      });
    }
  });

  await audit({
    actorId: actor.id,
    action: input.decision === "APPROVED" ? "hrms.leave.approve" : "hrms.leave.reject",
    entity: "HrLeaveRequest",
    entityId: id,
    meta: { level: request.currentLevel, final: isFinal || input.decision === "REJECTED" },
  });

  const updated = await prisma.hrLeaveRequest.findUniqueOrThrow({
    where: { id },
    include: requestInclude,
  });
  const names = await userNamesFor(updated.approvals.map((a) => a.approverId));
  return serializeRequest(updated, names);
}

export async function cancelLeaveRequest(actor: SessionUser, id: string) {
  requireHrms(actor);
  const request = await prisma.hrLeaveRequest.findUnique({
    where: { id },
    include: { employee: { select: { userId: true } } },
  });
  if (!request) throw new ApiError(404, "NOT_FOUND");
  const isAdmin =
    actor.isSuperAdmin || actor.memberships.some((m) => m.module === "HRMS" && m.role === "ADMIN");
  const isOwner = request.employee.userId !== null && request.employee.userId === actor.id;
  if (!isAdmin && !isOwner) throw new ApiError(403, "FORBIDDEN");
  if (request.status !== "PENDING") {
    throw new ApiError(409, "INVALID_TRANSITION", [
      { status: request.status, message: "Only pending requests can be cancelled" },
    ]);
  }
  const updated = await prisma.hrLeaveRequest.update({
    where: { id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
    include: requestInclude,
  });
  await audit({
    actorId: actor.id,
    action: "hrms.leave.cancel",
    entity: "HrLeaveRequest",
    entityId: id,
  });
  const names = await userNamesFor(updated.approvals.map((a) => a.approverId));
  return serializeRequest(updated, names);
}
