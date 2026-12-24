import type { Prisma } from "@/generated/prisma/client";
import type {
  HrAttendanceSource,
  HrAttendanceStatus,
  HrRegularizationStatus,
} from "@/generated/prisma/enums";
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
import { blankToNull, dayKey, parseDateOnly } from "./utils";

/* ---------------------------------- Shifts ---------------------------------- */

export function serializeShift(row: Prisma.HrShiftGetPayload<object>) {
  return {
    id: row.id,
    name: row.name,
    startTime: row.startTime,
    endTime: row.endTime,
    graceMinutes: row.graceMinutes,
    weeklyOffDays: row.weeklyOffDays,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listShifts(actor: SessionUser, includeInactive = false) {
  requireHrms(actor);
  const shifts = await prisma.hrShift.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
  return shifts.map(serializeShift);
}

export interface ShiftInput {
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes?: number;
  weeklyOffDays?: number[];
}

export async function createShift(actor: SessionUser, input: ShiftInput) {
  requireHrmsAdmin(actor);
  const shift = await prisma.hrShift.create({
    data: {
      name: input.name.trim(),
      startTime: input.startTime,
      endTime: input.endTime,
      graceMinutes: input.graceMinutes ?? 10,
      weeklyOffDays: input.weeklyOffDays ?? [0, 6],
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.shift.create",
    entity: "HrShift",
    entityId: shift.id,
  });
  return serializeShift(shift);
}

export async function updateShift(
  actor: SessionUser,
  id: string,
  input: Partial<ShiftInput> & { isActive?: boolean },
) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrShift.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  const shift = await prisma.hrShift.update({
    where: { id },
    data: {
      name: input.name?.trim(),
      startTime: input.startTime,
      endTime: input.endTime,
      graceMinutes: input.graceMinutes,
      weeklyOffDays: input.weeklyOffDays,
      isActive: input.isActive,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.shift.update",
    entity: "HrShift",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });
  return serializeShift(shift);
}

export async function deactivateShift(actor: SessionUser, id: string) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrShift.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  const shift = await prisma.hrShift.update({ where: { id }, data: { isActive: false } });
  await audit({
    actorId: actor.id,
    action: "hrms.shift.deactivate",
    entity: "HrShift",
    entityId: id,
  });
  return { id: shift.id, isActive: shift.isActive };
}

/* ---------------------------------- Rosters --------------------------------- */

const rosterInclude = {
  employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
  shift: { select: { id: true, name: true, startTime: true, endTime: true } },
} satisfies Prisma.HrRosterEntryInclude;

type RosterRow = Prisma.HrRosterEntryGetPayload<{ include: typeof rosterInclude }>;

function serializeRoster(row: RosterRow) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeName: `${row.employee.firstName} ${row.employee.lastName}`,
    employeeCode: row.employee.employeeCode,
    shiftId: row.shiftId,
    shiftName: row.shift.name,
    shiftStart: row.shift.startTime,
    shiftEnd: row.shift.endTime,
    date: row.date,
    note: row.note,
    createdById: row.createdById,
    createdAt: row.createdAt,
  };
}

export async function listRosters(
  actor: SessionUser,
  filters: {
    employeeId?: string;
    shiftId?: string;
    date?: string;
    from?: string;
    to?: string;
    weekStart?: string;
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

  let from: Date | undefined;
  let to: Date | undefined;
  if (filters.date) {
    from = parseDateOnly(filters.date, "date");
    to = from;
  } else if (filters.weekStart) {
    from = parseDateOnly(filters.weekStart, "weekStart");
    to = new Date(from.getTime() + 6 * 86_400_000);
  } else {
    from = filters.from ? parseDateOnly(filters.from, "from") : undefined;
    to = filters.to ? parseDateOnly(filters.to, "to") : undefined;
  }

  const where: Prisma.HrRosterEntryWhereInput = {
    ...(scope === "ALL" ? {} : { employeeId: { in: scope } }),
    ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
    ...(filters.shiftId ? { shiftId: filters.shiftId } : {}),
    ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.hrRosterEntry.findMany({
      where,
      include: rosterInclude,
      orderBy: [{ date: "asc" }, { employee: { firstName: "asc" } }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.hrRosterEntry.count({ where }),
  ]);
  return { items: rows.map(serializeRoster), meta: { page, limit, total } };
}

export async function createRoster(
  actor: SessionUser,
  input: { employeeId: string; shiftId: string; date: string; note?: string | null },
) {
  requireHrmsApprover(actor);
  await assertEmployeeAccess(actor, input.employeeId);
  const [employee, shift] = await Promise.all([
    prisma.hrEmployee.findFirst({
      where: { id: input.employeeId, deletedAt: null },
      select: { id: true },
    }),
    prisma.hrShift.findUnique({ where: { id: input.shiftId } }),
  ]);
  if (!employee) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "employeeId", message: "Employee was not found" },
    ]);
  }
  if (!shift?.isActive) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "shiftId", message: "Shift was not found or is inactive" },
    ]);
  }
  const date = parseDateOnly(input.date, "date");
  const row = await prisma.hrRosterEntry.upsert({
    where: { employeeId_date: { employeeId: input.employeeId, date } },
    create: {
      employeeId: input.employeeId,
      shiftId: input.shiftId,
      date,
      note: blankToNull(input.note) ?? null,
      createdById: actor.id,
    },
    update: {
      shiftId: input.shiftId,
      note: blankToNull(input.note) ?? null,
      createdById: actor.id,
    },
    include: rosterInclude,
  });
  await audit({
    actorId: actor.id,
    action: "hrms.roster.assign",
    entity: "HrRosterEntry",
    entityId: row.id,
    meta: { employeeId: input.employeeId, shiftId: input.shiftId, date: input.date },
  });
  return serializeRoster(row);
}

export async function deleteRoster(actor: SessionUser, id: string) {
  requireHrmsAdmin(actor);
  const row = await prisma.hrRosterEntry.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "NOT_FOUND");
  await prisma.hrRosterEntry.delete({ where: { id } });
  await audit({
    actorId: actor.id,
    action: "hrms.roster.delete",
    entity: "HrRosterEntry",
    entityId: id,
    meta: { employeeId: row.employeeId },
  });
  return { id };
}

/* -------------------------------- Attendance -------------------------------- */

const attendanceInclude = {
  employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
} satisfies Prisma.HrAttendanceInclude;

type AttendanceRow = Prisma.HrAttendanceGetPayload<{ include: typeof attendanceInclude }>;

function serializeAttendance(row: AttendanceRow) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeName: `${row.employee.firstName} ${row.employee.lastName}`,
    employeeCode: row.employee.employeeCode,
    date: row.date,
    status: row.status,
    checkIn: row.checkIn,
    checkOut: row.checkOut,
    lateMinutes: row.lateMinutes,
    source: row.source,
    note: row.note,
    recordedById: row.recordedById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface AttendanceListFilters {
  status?: HrAttendanceStatus;
  source?: HrAttendanceSource;
  employeeId?: string;
  date?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export async function listAttendance(actor: SessionUser, filters: AttendanceListFilters) {
  requireHrms(actor);
  const scope = await visibleEmployeeIds(actor);
  if (scope !== "ALL" && scope.length === 0) {
    return { items: [], meta: { page: filters.page ?? 1, limit: filters.limit ?? 20, total: 0 } };
  }
  if (filters.employeeId) await assertEmployeeAccess(actor, filters.employeeId);

  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const date = filters.date ? parseDateOnly(filters.date, "date") : undefined;
  const from = date ?? (filters.from ? parseDateOnly(filters.from, "from") : undefined);
  const to = date ?? (filters.to ? parseDateOnly(filters.to, "to") : undefined);

  const where: Prisma.HrAttendanceWhereInput = {
    ...(scope === "ALL" ? {} : { employeeId: { in: scope } }),
    ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.source ? { source: filters.source } : {}),
    ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.hrAttendance.findMany({
      where,
      include: attendanceInclude,
      orderBy: [{ date: "desc" }, { employee: { firstName: "asc" } }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.hrAttendance.count({ where }),
  ]);
  return { items: rows.map(serializeAttendance), meta: { page, limit, total } };
}

export interface CreateAttendanceInput {
  employeeId?: string | null;
  date: string;
  status: HrAttendanceStatus;
  checkIn?: string | null;
  checkOut?: string | null;
  lateMinutes?: number | null;
  source?: HrAttendanceSource;
  note?: string | null;
}

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function validateAttendanceTimes(checkIn?: string | null, checkOut?: string | null): void {
  if (checkIn && checkOut && checkOut <= checkIn) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "checkOut", message: "Check-out must be after check-in" },
    ]);
  }
}

export async function createAttendance(actor: SessionUser, input: CreateAttendanceInput) {
  requireHrms(actor);
  const own = await actorEmployee(actor);
  const isAdmin =
    actor.isSuperAdmin || actor.memberships.some((m) => m.module === "HRMS" && m.role === "ADMIN");
  const isApprover =
    actor.isSuperAdmin ||
    actor.memberships.some(
      (m) => m.module === "HRMS" && (m.role === "ADMIN" || m.role === "TEAM_LEADER"),
    );
  const employeeId = input.employeeId || own?.id;
  if (!employeeId) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "employeeId", message: "No employee record is linked to your account" },
    ]);
  }
  if (!isApprover && own?.id !== employeeId) throw new ApiError(403, "FORBIDDEN");
  if (isApprover) await assertEmployeeAccess(actor, employeeId);

  const date = parseDateOnly(input.date, "date");
  if (date.getTime() > todayUtc().getTime()) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "date", message: "Attendance cannot be recorded for future dates" },
    ]);
  }
  validateAttendanceTimes(input.checkIn, input.checkOut);

  const employee = await prisma.hrEmployee.findFirst({
    where: { id: employeeId, deletedAt: null },
    select: { id: true, status: true },
  });
  if (!employee) throw new ApiError(404, "NOT_FOUND");
  if (employee.status === "EXITED") {
    throw new ApiError(409, "EMPLOYEE_NOT_ELIGIBLE", [
      { message: "Attendance cannot be recorded for exited employees" },
    ]);
  }

  const existing = await prisma.hrAttendance.findUnique({
    where: { employeeId_date: { employeeId, date } },
    select: { id: true },
  });
  if (existing) {
    throw new ApiError(409, "ATTENDANCE_EXISTS", [
      { message: "Attendance already exists for this employee and date", conflictId: existing.id },
    ]);
  }

  const source = input.source ?? (isAdmin || isApprover ? "MANUAL" : "MANUAL");
  const row = await prisma.hrAttendance.create({
    data: {
      employeeId,
      date,
      status: input.status,
      checkIn: input.checkIn ?? null,
      checkOut: input.checkOut ?? null,
      lateMinutes: input.lateMinutes ?? 0,
      source,
      note: blankToNull(input.note) ?? null,
      recordedById: actor.id,
    },
    include: attendanceInclude,
  });
  await audit({
    actorId: actor.id,
    action: "hrms.attendance.create",
    entity: "HrAttendance",
    entityId: row.id,
    meta: { employeeId, date: dayKey(date), status: row.status, source: row.source },
  });
  return serializeAttendance(row);
}

export async function updateAttendance(
  actor: SessionUser,
  id: string,
  input: {
    status?: HrAttendanceStatus;
    checkIn?: string | null;
    checkOut?: string | null;
    lateMinutes?: number | null;
    source?: HrAttendanceSource;
    note?: string | null;
  },
) {
  requireHrmsApprover(actor);
  const existing = await prisma.hrAttendance.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  await assertEmployeeAccess(actor, existing.employeeId);

  const checkIn = input.checkIn !== undefined ? input.checkIn : existing.checkIn;
  const checkOut = input.checkOut !== undefined ? input.checkOut : existing.checkOut;
  validateAttendanceTimes(checkIn, checkOut);

  const row = await prisma.hrAttendance.update({
    where: { id },
    data: {
      status: input.status,
      checkIn: input.checkIn !== undefined ? input.checkIn : undefined,
      checkOut: input.checkOut !== undefined ? input.checkOut : undefined,
      lateMinutes: input.lateMinutes !== undefined ? (input.lateMinutes ?? 0) : undefined,
      source: input.source,
      note: input.note !== undefined ? (blankToNull(input.note) ?? null) : undefined,
      recordedById: actor.id,
    },
    include: attendanceInclude,
  });
  await audit({
    actorId: actor.id,
    action: "hrms.attendance.update",
    entity: "HrAttendance",
    entityId: id,
    meta: { employeeId: row.employeeId, status: row.status },
  });
  return serializeAttendance(row);
}

export async function deleteAttendance(actor: SessionUser, id: string) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrAttendance.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  await prisma.hrAttendance.delete({ where: { id } });
  await audit({
    actorId: actor.id,
    action: "hrms.attendance.delete",
    entity: "HrAttendance",
    entityId: id,
    meta: { employeeId: existing.employeeId },
  });
  return { id };
}

/* ------------------------------ Regularizations ------------------------------ */

const regularizationInclude = {
  employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
} satisfies Prisma.HrRegularizationRequestInclude;

type RegularizationRow = Prisma.HrRegularizationRequestGetPayload<{
  include: typeof regularizationInclude;
}>;

function serializeRegularization(row: RegularizationRow) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeName: `${row.employee.firstName} ${row.employee.lastName}`,
    employeeCode: row.employee.employeeCode,
    date: row.date,
    requestedStatus: row.requestedStatus,
    reason: row.reason,
    status: row.status,
    reviewedById: row.reviewedById,
    reviewNote: row.reviewNote,
    decidedAt: row.decidedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listRegularizations(
  actor: SessionUser,
  filters: {
    status?: HrRegularizationStatus;
    employeeId?: string;
    date?: string;
    from?: string;
    to?: string;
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
  const date = filters.date ? parseDateOnly(filters.date, "date") : undefined;
  const from = date ?? (filters.from ? parseDateOnly(filters.from, "from") : undefined);
  const to = date ?? (filters.to ? parseDateOnly(filters.to, "to") : undefined);

  const where: Prisma.HrRegularizationRequestWhereInput = {
    ...(scope === "ALL" ? {} : { employeeId: { in: scope } }),
    ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.hrRegularizationRequest.findMany({
      where,
      include: regularizationInclude,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.hrRegularizationRequest.count({ where }),
  ]);
  return { items: rows.map(serializeRegularization), meta: { page, limit, total } };
}

export async function createRegularization(
  actor: SessionUser,
  input: {
    employeeId?: string | null;
    date: string;
    requestedStatus: HrAttendanceStatus;
    reason: string;
  },
) {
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
  if (!isAdmin && own?.id !== employeeId) throw new ApiError(403, "FORBIDDEN");
  await assertEmployeeAccess(actor, employeeId);

  const date = parseDateOnly(input.date, "date");
  if (date.getTime() > todayUtc().getTime()) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "date", message: "Regularization cannot be requested for future dates" },
    ]);
  }

  const employee = await prisma.hrEmployee.findFirst({
    where: { id: employeeId, deletedAt: null },
    select: { id: true, status: true },
  });
  if (!employee) throw new ApiError(404, "NOT_FOUND");
  if (employee.status === "EXITED") {
    throw new ApiError(409, "EMPLOYEE_NOT_ELIGIBLE");
  }

  const duplicate = await prisma.hrRegularizationRequest.findFirst({
    where: { employeeId, date, status: "PENDING" },
    select: { id: true },
  });
  if (duplicate) {
    throw new ApiError(409, "REGULARIZATION_EXISTS", [
      {
        message: "A pending regularization already exists for this date",
        conflictId: duplicate.id,
      },
    ]);
  }

  const row = await prisma.hrRegularizationRequest.create({
    data: {
      employeeId,
      date,
      requestedStatus: input.requestedStatus,
      reason: input.reason.trim(),
    },
    include: regularizationInclude,
  });
  await audit({
    actorId: actor.id,
    action: "hrms.regularization.request",
    entity: "HrRegularizationRequest",
    entityId: row.id,
    meta: { employeeId, date: dayKey(date), requestedStatus: row.requestedStatus },
  });
  return serializeRegularization(row);
}

export async function decideRegularization(
  actor: SessionUser,
  id: string,
  input: { decision: "APPROVED" | "REJECTED"; reviewNote?: string | null },
) {
  requireHrmsApprover(actor);
  const existing = await prisma.hrRegularizationRequest.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  await assertEmployeeAccess(actor, existing.employeeId);
  if (existing.status !== "PENDING") {
    throw new ApiError(409, "INVALID_TRANSITION", [{ status: existing.status }]);
  }

  const row = await prisma.$transaction(async (tx) => {
    if (input.decision === "APPROVED") {
      await tx.hrAttendance.upsert({
        where: { employeeId_date: { employeeId: existing.employeeId, date: existing.date } },
        create: {
          employeeId: existing.employeeId,
          date: existing.date,
          status: existing.requestedStatus,
          source: "MANUAL",
          note: `Regularized: ${existing.reason}`,
          recordedById: actor.id,
        },
        update: {
          status: existing.requestedStatus,
          source: "MANUAL",
          note: `Regularized: ${existing.reason}`,
          recordedById: actor.id,
        },
      });
    }
    return tx.hrRegularizationRequest.update({
      where: { id },
      data: {
        status: input.decision,
        reviewedById: actor.id,
        reviewNote: blankToNull(input.reviewNote) ?? null,
        decidedAt: new Date(),
      },
      include: regularizationInclude,
    });
  });

  await audit({
    actorId: actor.id,
    action:
      input.decision === "APPROVED" ? "hrms.regularization.approve" : "hrms.regularization.reject",
    entity: "HrRegularizationRequest",
    entityId: id,
    meta: { employeeId: row.employeeId, date: dayKey(row.date), status: row.status },
  });
  return serializeRegularization(row);
}
