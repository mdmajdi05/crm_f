import type { Prisma } from "@/generated/prisma/client";
import type { HrTimesheetStatus } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import {
  actorEmployee,
  assertEmployeeAccess,
  requireHrms,
  requireHrmsApprover,
  visibleEmployeeIds,
} from "./policy";
import { blankToNull, dayKey, parseDateOnly, round2 } from "./utils";

const timesheetInclude = {
  employee: {
    select: { id: true, firstName: true, lastName: true, employeeCode: true, userId: true },
  },
  entries: { orderBy: [{ workDate: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.HrTimesheetInclude;

type TimesheetRow = Prisma.HrTimesheetGetPayload<{ include: typeof timesheetInclude }>;

function serializeTimesheet(row: TimesheetRow) {
  const totalHours = round2(row.entries.reduce((sum, entry) => sum + entry.hours, 0));
  const overtimeHours = round2(row.entries.reduce((sum, entry) => sum + entry.overtimeHours, 0));
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeName: `${row.employee.firstName} ${row.employee.lastName}`,
    employeeCode: row.employee.employeeCode,
    weekStart: row.weekStart,
    status: row.status,
    submittedAt: row.submittedAt,
    approvedById: row.approvedById,
    approvedAt: row.approvedAt,
    reviewNote: row.reviewNote,
    totalHours,
    overtimeHours,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    entries: row.entries.map((entry) => ({
      id: entry.id,
      workDate: entry.workDate,
      project: entry.project,
      task: entry.task,
      hours: entry.hours,
      overtimeHours: entry.overtimeHours,
      description: entry.description,
    })),
  };
}

function assertMonday(date: Date, field: string): void {
  if (date.getUTCDay() !== 1) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field, message: "Week start must be a Monday" },
    ]);
  }
}

export interface TimesheetEntryInput {
  workDate: string;
  project?: string | null;
  task?: string | null;
  hours: number;
  overtimeHours?: number;
  description?: string | null;
}

function normalizeEntries(
  weekStart: Date,
  entries: TimesheetEntryInput[],
): Array<{
  workDate: Date;
  project: string | null;
  task: string | null;
  hours: number;
  overtimeHours: number;
  description: string | null;
}> {
  const end = new Date(weekStart.getTime() + 6 * 86_400_000);
  const errors: Array<{ field: string; message: string }> = [];
  const normalized = entries.map((entry, index) => {
    const workDate = parseDateOnly(entry.workDate, `entries.${index}.workDate`);
    if (workDate.getTime() < weekStart.getTime() || workDate.getTime() > end.getTime()) {
      errors.push({
        field: `entries.${index}.workDate`,
        message: "Entry date must fall within the selected week",
      });
    }
    if (entry.overtimeHours !== undefined && entry.overtimeHours > entry.hours) {
      errors.push({
        field: `entries.${index}.overtimeHours`,
        message: "Overtime hours cannot exceed total hours",
      });
    }
    return {
      workDate,
      project: blankToNull(entry.project) ?? null,
      task: blankToNull(entry.task) ?? null,
      hours: entry.hours,
      overtimeHours: entry.overtimeHours ?? 0,
      description: blankToNull(entry.description) ?? null,
    };
  });

  // Guard against impossible daily totals.
  const perDay = new Map<string, number>();
  for (const entry of normalized) {
    const key = dayKey(entry.workDate);
    perDay.set(key, round2((perDay.get(key) ?? 0) + entry.hours));
  }
  for (const [key, hours] of perDay) {
    if (hours > 24) {
      errors.push({ field: "entries", message: `Total hours on ${key} cannot exceed 24` });
    }
  }
  if (errors.length > 0) throw new ApiError(422, "VALIDATION_ERROR", errors);
  return normalized;
}

export async function listTimesheets(
  actor: SessionUser,
  filters: {
    status?: HrTimesheetStatus;
    employeeId?: string;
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
  const weekStart = filters.weekStart ? parseDateOnly(filters.weekStart, "weekStart") : undefined;
  const from = filters.from ? parseDateOnly(filters.from, "from") : undefined;
  const to = filters.to ? parseDateOnly(filters.to, "to") : undefined;

  const where: Prisma.HrTimesheetWhereInput = {
    ...(scope === "ALL" ? {} : { employeeId: { in: scope } }),
    ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(weekStart ? { weekStart } : {}),
    ...(from || to
      ? { weekStart: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.hrTimesheet.findMany({
      where,
      include: timesheetInclude,
      orderBy: [{ weekStart: "desc" }, { employee: { firstName: "asc" } }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.hrTimesheet.count({ where }),
  ]);
  return { items: rows.map(serializeTimesheet), meta: { page, limit, total } };
}

export async function createTimesheet(
  actor: SessionUser,
  input: {
    employeeId?: string | null;
    weekStart: string;
    entries: TimesheetEntryInput[];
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

  const employee = await prisma.hrEmployee.findFirst({
    where: { id: employeeId, deletedAt: null },
    select: { id: true, status: true },
  });
  if (!employee) throw new ApiError(404, "NOT_FOUND");
  if (employee.status === "EXITED") {
    throw new ApiError(409, "EMPLOYEE_NOT_ELIGIBLE");
  }

  const weekStart = parseDateOnly(input.weekStart, "weekStart");
  assertMonday(weekStart, "weekStart");
  const entries = normalizeEntries(weekStart, input.entries);

  const existing = await prisma.hrTimesheet.findUnique({
    where: { employeeId_weekStart: { employeeId, weekStart } },
    select: { id: true, status: true },
  });
  if (existing && existing.status !== "DRAFT" && existing.status !== "REJECTED") {
    throw new ApiError(409, "TIMESHEET_LOCKED", [
      {
        status: existing.status,
        conflictId: existing.id,
        message: "Timesheet is already submitted or approved",
      },
    ]);
  }

  const row = await prisma.$transaction(async (tx) => {
    if (existing) {
      await tx.hrTimesheetEntry.deleteMany({ where: { timesheetId: existing.id } });
      return tx.hrTimesheet.update({
        where: { id: existing.id },
        data: {
          status: "DRAFT",
          entries: { create: entries },
          submittedAt: null,
          approvedById: null,
          approvedAt: null,
          reviewNote: null,
        },
        include: timesheetInclude,
      });
    }
    return tx.hrTimesheet.create({
      data: {
        employeeId,
        weekStart,
        status: "DRAFT",
        entries: { create: entries },
      },
      include: timesheetInclude,
    });
  });

  await audit({
    actorId: actor.id,
    action: "hrms.timesheet.save",
    entity: "HrTimesheet",
    entityId: row.id,
    meta: { employeeId, weekStart: input.weekStart, entries: entries.length },
  });
  return serializeTimesheet(row);
}

export async function updateTimesheet(
  actor: SessionUser,
  id: string,
  input: {
    action?: "save" | "submit" | "approve" | "reject";
    entries?: TimesheetEntryInput[];
    reviewNote?: string | null;
  },
) {
  requireHrms(actor);
  const timesheet = await prisma.hrTimesheet.findUnique({
    where: { id },
    include: timesheetInclude,
  });
  if (!timesheet) throw new ApiError(404, "NOT_FOUND");

  const action = input.action ?? "save";
  const isOwner = timesheet.employee.userId !== null && timesheet.employee.userId === actor.id;
  const isAdmin =
    actor.isSuperAdmin || actor.memberships.some((m) => m.module === "HRMS" && m.role === "ADMIN");

  if (action === "save" || action === "submit") {
    if (!isOwner) throw new ApiError(403, "FORBIDDEN");
    if (timesheet.status !== "DRAFT" && timesheet.status !== "REJECTED") {
      throw new ApiError(409, "INVALID_TRANSITION", [{ status: timesheet.status }]);
    }
    const entries = input.entries
      ? normalizeEntries(timesheet.weekStart, input.entries)
      : undefined;

    const row = await prisma.$transaction(async (tx) => {
      if (entries) {
        await tx.hrTimesheetEntry.deleteMany({ where: { timesheetId: id } });
        await tx.hrTimesheetEntry.createMany({
          data: entries.map((entry) => ({ ...entry, timesheetId: id })),
        });
      }
      return tx.hrTimesheet.update({
        where: { id },
        data: {
          status: action === "submit" ? "SUBMITTED" : "DRAFT",
          submittedAt: action === "submit" ? new Date() : null,
          reviewNote: action === "submit" ? null : timesheet.reviewNote,
        },
        include: timesheetInclude,
      });
    });

    await audit({
      actorId: actor.id,
      action: action === "submit" ? "hrms.timesheet.submit" : "hrms.timesheet.save",
      entity: "HrTimesheet",
      entityId: id,
      meta: { employeeId: row.employeeId, weekStart: dayKey(row.weekStart) },
    });
    return serializeTimesheet(row);
  }

  // approve / reject
  requireHrmsApprover(actor);
  await assertEmployeeAccess(actor, timesheet.employeeId);
  if (!isAdmin && isOwner) {
    throw new ApiError(403, "FORBIDDEN", [{ message: "You cannot review your own timesheet" }]);
  }
  if (timesheet.status !== "SUBMITTED") {
    throw new ApiError(409, "INVALID_TRANSITION", [{ status: timesheet.status }]);
  }

  const row = await prisma.hrTimesheet.update({
    where: { id },
    data: {
      status: action === "approve" ? "APPROVED" : "REJECTED",
      approvedById: actor.id,
      approvedAt: new Date(),
      reviewNote: blankToNull(input.reviewNote) ?? null,
    },
    include: timesheetInclude,
  });
  await audit({
    actorId: actor.id,
    action: action === "approve" ? "hrms.timesheet.approve" : "hrms.timesheet.reject",
    entity: "HrTimesheet",
    entityId: id,
    meta: { employeeId: row.employeeId, weekStart: dayKey(row.weekStart) },
  });
  return serializeTimesheet(row);
}
