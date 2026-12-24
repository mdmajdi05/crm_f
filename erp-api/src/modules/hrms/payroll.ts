import {
  type HrExportFormat,
  type HrExportTemplate as HrExportTemplateModel,
  type HrPayrollExport,
  Prisma,
} from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { requireHrmsAdmin, requireHrmsApprover, visibleEmployeeIds } from "./policy";
import { dayKey, formatDateOnly, parseDateOnly, round2, yearOf } from "./utils";
import { buildXlsx } from "./xlsx";

export const PAYROLL_COLUMNS = [
  { key: "employeeCode", label: "Employee Code" },
  { key: "fullName", label: "Employee Name" },
  { key: "workEmail", label: "Work Email" },
  { key: "phone", label: "Phone" },
  { key: "department", label: "Department" },
  { key: "designation", label: "Designation" },
  { key: "manager", label: "Reporting Manager" },
  { key: "location", label: "Location" },
  { key: "employmentType", label: "Employment Type" },
  { key: "status", label: "Status" },
  { key: "joinDate", label: "Join Date" },
  { key: "exitDate", label: "Exit Date" },
  { key: "baseSalary", label: "Base Salary" },
  { key: "currency", label: "Currency" },
  { key: "leaveEntitled", label: "Leave Entitled" },
  { key: "leaveUsed", label: "Leave Used" },
  { key: "leaveAvailable", label: "Leave Available" },
  { key: "daysPresent", label: "Days Present" },
  { key: "daysAbsent", label: "Days Absent" },
  { key: "daysOnLeave", label: "Days On Leave" },
  { key: "totalHours", label: "Timesheet Hours" },
  { key: "overtimeHours", label: "Overtime Hours" },
] as const;

export type PayrollColumnKey = (typeof PAYROLL_COLUMNS)[number]["key"];

export const DEFAULT_PAYROLL_COLUMNS: PayrollColumnKey[] = [
  "employeeCode",
  "fullName",
  "department",
  "designation",
  "status",
  "baseSalary",
  "currency",
  "leaveAvailable",
  "daysPresent",
  "daysAbsent",
  "daysOnLeave",
  "totalHours",
  "overtimeHours",
];

function assertColumns(columns: string[]): PayrollColumnKey[] {
  const valid = new Set(PAYROLL_COLUMNS.map((column) => column.key));
  const invalid = columns.filter((column) => !valid.has(column as PayrollColumnKey));
  if (invalid.length > 0) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "columns", message: `Unknown payroll columns: ${invalid.join(", ")}` },
    ]);
  }
  if (new Set(columns).size !== columns.length) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "columns", message: "Duplicate payroll columns are not allowed" },
    ]);
  }
  return columns as PayrollColumnKey[];
}

/* --------------------------------- Templates --------------------------------- */

function serializeTemplate(template: HrExportTemplateModel) {
  return {
    id: template.id,
    name: template.name,
    format: template.format,
    columns: template.columns,
    filters: template.filters,
    isActive: template.isActive,
    createdById: template.createdById,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  };
}

export async function listExportTemplates(actor: SessionUser, includeInactive = false) {
  requireHrmsAdmin(actor);
  const templates = await prisma.hrExportTemplate.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
  return templates.map(serializeTemplate);
}

export async function createExportTemplate(
  actor: SessionUser,
  input: { name: string; format?: HrExportFormat; columns: string[] },
) {
  requireHrmsAdmin(actor);
  const columns = assertColumns(input.columns);
  const template = await prisma.hrExportTemplate.create({
    data: {
      name: input.name.trim(),
      format: input.format ?? "CSV",
      columns,
      createdById: actor.id,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.exportTemplate.create",
    entity: "HrExportTemplate",
    entityId: template.id,
    meta: { format: template.format, columns: columns.length },
  });
  return serializeTemplate(template);
}

export async function updateExportTemplate(
  actor: SessionUser,
  id: string,
  input: {
    name?: string;
    format?: HrExportFormat;
    columns?: string[];
    filters?: Record<string, unknown> | null;
    isActive?: boolean;
  },
) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrExportTemplate.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  const columns = input.columns ? assertColumns(input.columns) : undefined;
  const template = await prisma.hrExportTemplate.update({
    where: { id },
    data: {
      name: input.name?.trim(),
      format: input.format,
      columns,
      filters:
        input.filters !== undefined
          ? input.filters === null
            ? Prisma.JsonNull
            : (input.filters as Prisma.InputJsonValue)
          : undefined,
      isActive: input.isActive,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.exportTemplate.update",
    entity: "HrExportTemplate",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });
  return serializeTemplate(template);
}

export async function deleteExportTemplate(actor: SessionUser, id: string) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrExportTemplate.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  await prisma.hrExportTemplate.delete({ where: { id } });
  await audit({
    actorId: actor.id,
    action: "hrms.exportTemplate.delete",
    entity: "HrExportTemplate",
    entityId: id,
  });
  return { id };
}

/* --------------------------------- Exports ---------------------------------- */

function contentEncodingFor(format: HrExportFormat): "utf8" | "base64" {
  return format === "XLSX" ? "base64" : "utf8";
}

function serializeExport(row: HrPayrollExport, includeContent = false) {
  return {
    id: row.id,
    templateId: row.templateId,
    createdById: row.createdById,
    format: row.format,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    columns: row.columns,
    fileName: row.fileName,
    rowCount: row.rowCount,
    status: row.status,
    filters: row.filters === null ? null : row.filters,
    contentEncoding: contentEncodingFor(row.format),
    ...(includeContent ? { content: row.content } : {}),
    createdAt: row.createdAt,
  };
}

export async function listExports(
  actor: SessionUser,
  filters: { format?: HrExportFormat; q?: string; page?: number; limit?: number },
) {
  requireHrmsAdmin(actor);
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const where: Prisma.HrPayrollExportWhereInput = {
    ...(filters.format ? { format: filters.format } : {}),
    ...(filters.q ? { fileName: { contains: filters.q, mode: "insensitive" } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.hrPayrollExport.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.hrPayrollExport.count({ where }),
  ]);
  return { items: rows.map((row) => serializeExport(row)), meta: { page, limit, total } };
}

export async function getExport(actor: SessionUser, id: string) {
  requireHrmsAdmin(actor);
  const row = await prisma.hrPayrollExport.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "NOT_FOUND");
  return serializeExport(row, true);
}

export interface CreateExportInput {
  format?: HrExportFormat;
  templateId?: string | null;
  periodStart: string;
  periodEnd: string;
  columns?: string[];
  departmentId?: string | null;
  status?: "ACTIVE" | "PROBATION" | "CONFIRMED" | "ON_LEAVE" | null;
}

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // Neutralise spreadsheet formula injection in CSV.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function createExport(actor: SessionUser, input: CreateExportInput) {
  requireHrmsAdmin(actor);
  const periodStart = parseDateOnly(input.periodStart, "periodStart");
  const periodEnd = parseDateOnly(input.periodEnd, "periodEnd");
  if (periodEnd.getTime() < periodStart.getTime()) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "periodEnd", message: "Period end must be on or after the period start" },
    ]);
  }

  let template: HrExportTemplateModel | null = null;
  if (input.templateId) {
    template = await prisma.hrExportTemplate.findUnique({ where: { id: input.templateId } });
    if (!template) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "templateId", message: "Export template was not found" },
      ]);
    }
  }

  const format: HrExportFormat = input.format ?? template?.format ?? "CSV";
  const columns = assertColumns(
    input.columns && input.columns.length > 0
      ? input.columns
      : template?.columns && template.columns.length > 0
        ? template.columns
        : DEFAULT_PAYROLL_COLUMNS,
  );

  const where: Prisma.HrEmployeeWhereInput = {
    deletedAt: null,
    ...(input.departmentId ? { departmentId: input.departmentId } : {}),
    ...(input.status
      ? { status: input.status }
      : { status: { in: ["ACTIVE", "PROBATION", "CONFIRMED", "ON_LEAVE"] } }),
  };

  const employees = await prisma.hrEmployee.findMany({
    where,
    include: {
      department: { select: { name: true } },
      designation: { select: { title: true } },
      manager: { select: { firstName: true, lastName: true } },
      contracts: {
        where: { status: "ACTIVE" },
        orderBy: [{ startDate: "desc" }],
        take: 1,
      },
      leaveRequests: {
        where: { status: "APPROVED", startDate: { lte: periodEnd }, endDate: { gte: periodStart } },
        select: { days: true },
      },
      attendance: {
        where: { date: { gte: periodStart, lte: periodEnd } },
        select: { status: true },
      },
      timesheets: {
        where: {
          status: "APPROVED",
          weekStart: {
            gte: new Date(periodStart.getTime() - 6 * 86_400_000),
            lte: periodEnd,
          },
        },
        include: {
          entries: {
            where: { workDate: { gte: periodStart, lte: periodEnd } },
            select: { hours: true, overtimeHours: true },
          },
        },
      },
      leaveBalances: {
        where: { year: yearOf(periodStart) },
        select: { entitled: true, carriedForward: true, adjusted: true, used: true },
      },
    },
    orderBy: [{ employeeCode: "asc" }],
  });

  const columnLabels = new Map(PAYROLL_COLUMNS.map((column) => [column.key, column.label]));
  const rows: Array<Record<PayrollColumnKey, string | number>> = employees.map((employee) => {
    const contract = employee.contracts[0];
    const leaveEntitled = employee.leaveBalances.reduce(
      (sum, balance) => sum + balance.entitled + balance.carriedForward + balance.adjusted,
      0,
    );
    const leaveUsed = employee.leaveBalances.reduce((sum, balance) => sum + balance.used, 0);
    const daysPresent = employee.attendance.filter((a) =>
      ["PRESENT", "LATE", "HALF_DAY", "REMOTE"].includes(a.status),
    ).length;
    const daysAbsent = employee.attendance.filter((a) => a.status === "ABSENT").length;
    const daysOnLeave = employee.attendance.filter((a) => a.status === "ON_LEAVE").length;
    const totalHours = employee.timesheets.reduce(
      (sum, sheet) => sum + sheet.entries.reduce((acc, entry) => acc + entry.hours, 0),
      0,
    );
    const overtimeHours = employee.timesheets.reduce(
      (sum, sheet) => sum + sheet.entries.reduce((acc, entry) => acc + entry.overtimeHours, 0),
      0,
    );

    return {
      employeeCode: employee.employeeCode,
      fullName: `${employee.firstName} ${employee.lastName}`,
      workEmail: employee.workEmail,
      phone: employee.phone ?? "",
      department: employee.department?.name ?? "",
      designation: employee.designation?.title ?? "",
      manager: employee.manager ? `${employee.manager.firstName} ${employee.manager.lastName}` : "",
      location: employee.location,
      employmentType: employee.employmentType,
      status: employee.status,
      joinDate: formatDateOnly(employee.joinDate),
      exitDate: employee.exitDate ? formatDateOnly(employee.exitDate) : "",
      baseSalary: contract ? Number(contract.salary) : 0,
      currency: contract?.currency ?? "INR",
      leaveEntitled: round2(leaveEntitled),
      leaveUsed: round2(leaveUsed),
      leaveAvailable: round2(leaveEntitled - leaveUsed),
      daysPresent,
      daysAbsent,
      daysOnLeave,
      totalHours: round2(totalHours),
      overtimeHours: round2(overtimeHours),
    };
  });

  const header = columns.map((key) => columnLabels.get(key) ?? key);
  const table: Array<Array<string | number>> = [
    header,
    ...rows.map((row) => columns.map((key) => row[key])),
  ];

  const fileName = `payroll-${dayKey(periodStart)}_${dayKey(periodEnd)}.${format.toLowerCase()}`;
  let content: string;
  if (format === "XLSX") {
    content = buildXlsx(table).toString("base64");
  } else {
    content = table.map((row) => row.map(csvCell).join(",")).join("\r\n");
  }

  const record = await prisma.hrPayrollExport.create({
    data: {
      templateId: template?.id ?? null,
      createdById: actor.id,
      format,
      periodStart,
      periodEnd,
      columns,
      fileName,
      rowCount: rows.length,
      status: "COMPLETED",
      filters: {
        ...(input.departmentId ? { departmentId: input.departmentId } : {}),
        ...(input.status ? { status: input.status } : {}),
      },
      content,
    },
  });

  await audit({
    actorId: actor.id,
    action: "hrms.payrollExport.generate",
    entity: "HrPayrollExport",
    entityId: record.id,
    meta: {
      format,
      rowCount: rows.length,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
    },
  });

  return serializeExport(record);
}

/* --------------------------------- Reporting -------------------------------- */

export async function hrSummary(actor: SessionUser, filters: { from?: string; to?: string }) {
  requireHrmsApprover(actor);
  const scope = await visibleEmployeeIds(actor);
  const employeeWhere: Prisma.HrEmployeeWhereInput = {
    deletedAt: null,
    ...(scope === "ALL" ? {} : { id: { in: scope } }),
  };

  const today = new Date();
  const from = filters.from
    ? parseDateOnly(filters.from, "from")
    : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const to = filters.to ? parseDateOnly(filters.to, "to") : today;

  const [statusGroups, departmentGroups, attendanceGroups, leaveGroups, timesheets, pendingLeaves] =
    await Promise.all([
      prisma.hrEmployee.groupBy({
        by: ["status"],
        where: employeeWhere,
        _count: { _all: true },
      }),
      prisma.hrEmployee.groupBy({
        by: ["departmentId"],
        where: employeeWhere,
        _count: { _all: true },
      }),
      prisma.hrAttendance.groupBy({
        by: ["status"],
        where: { date: { gte: from, lte: to }, employee: employeeWhere },
        _count: { _all: true },
      }),
      prisma.hrLeaveRequest.groupBy({
        by: ["status"],
        where: { employee: employeeWhere, startDate: { lte: to }, endDate: { gte: from } },
        _count: { _all: true },
        _sum: { days: true },
      }),
      prisma.hrTimesheet.groupBy({
        by: ["status"],
        where: { employee: employeeWhere, weekStart: { gte: from, lte: to } },
        _count: { _all: true },
      }),
      prisma.hrLeaveRequest.count({
        where: { employee: employeeWhere, status: "PENDING" },
      }),
    ]);

  const departments = await prisma.hrDepartment.findMany({
    where: {
      id: {
        in: departmentGroups.map((g) => g.departmentId).filter((id): id is string => Boolean(id)),
      },
    },
    select: { id: true, name: true },
  });
  const departmentNames = new Map(departments.map((d) => [d.id, d.name]));

  return {
    from: formatDateOnly(from),
    to: formatDateOnly(to),
    statusBreakdown: statusGroups.map((group) => ({
      status: group.status,
      count: group._count._all,
    })),
    departmentHeadcount: departmentGroups.map((group) => ({
      departmentId: group.departmentId,
      departmentName: group.departmentId
        ? (departmentNames.get(group.departmentId) ?? "Unknown")
        : "Unassigned",
      count: group._count._all,
    })),
    attendanceBreakdown: attendanceGroups.map((group) => ({
      status: group.status,
      count: group._count._all,
    })),
    leaveBreakdown: leaveGroups.map((group) => ({
      status: group.status,
      count: group._count._all,
      days: round2(group._sum.days ?? 0),
    })),
    timesheetBreakdown: timesheets.map((group) => ({
      status: group.status,
      count: group._count._all,
    })),
    pendingLeaves,
  };
}
