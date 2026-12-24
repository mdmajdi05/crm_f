import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { requireHrms, requireHrmsAdmin } from "./policy";

function blankToNull(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/* -------------------------------- Departments ------------------------------- */

export async function listDepartments(actor: SessionUser, includeInactive = false) {
  requireHrms(actor);
  const departments = await prisma.hrDepartment.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: {
      _count: { select: { employees: { where: { deletedAt: null } }, designations: true } },
    },
  });
  return departments.map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    description: d.description,
    headEmployeeId: d.headEmployeeId,
    isActive: d.isActive,
    employeesCount: d._count.employees,
    designationsCount: d._count.designations,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  }));
}

export interface DepartmentInput {
  name: string;
  code: string;
  description?: string | null;
  headEmployeeId?: string | null;
}

async function assertHeadEmployee(headEmployeeId: string | null | undefined): Promise<void> {
  if (!headEmployeeId) return;
  const employee = await prisma.hrEmployee.findFirst({
    where: { id: headEmployeeId, deletedAt: null },
    select: { id: true },
  });
  if (!employee) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "headEmployeeId", message: "Head employee was not found" },
    ]);
  }
}

export async function createDepartment(actor: SessionUser, input: DepartmentInput) {
  requireHrmsAdmin(actor);
  await assertHeadEmployee(input.headEmployeeId);
  const department = await prisma.hrDepartment.create({
    data: {
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      description: blankToNull(input.description) ?? null,
      headEmployeeId: input.headEmployeeId ?? null,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.department.create",
    entity: "HrDepartment",
    entityId: department.id,
    meta: { code: department.code },
  });
  return department;
}

export async function updateDepartment(
  actor: SessionUser,
  id: string,
  input: Partial<DepartmentInput> & { isActive?: boolean },
) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrDepartment.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  await assertHeadEmployee(input.headEmployeeId);

  const department = await prisma.hrDepartment.update({
    where: { id },
    data: {
      name: input.name?.trim(),
      code: input.code?.trim().toUpperCase(),
      description: blankToNull(input.description),
      headEmployeeId: blankToNull(input.headEmployeeId),
      isActive: input.isActive,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.department.update",
    entity: "HrDepartment",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });
  return department;
}

export async function deactivateDepartment(actor: SessionUser, id: string) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrDepartment.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  const department = await prisma.hrDepartment.update({ where: { id }, data: { isActive: false } });
  await audit({
    actorId: actor.id,
    action: "hrms.department.deactivate",
    entity: "HrDepartment",
    entityId: id,
  });
  return { id: department.id, isActive: department.isActive };
}

/* ------------------------------- Designations ------------------------------- */

export async function listDesignations(actor: SessionUser, includeInactive = false) {
  requireHrms(actor);
  const designations = await prisma.hrDesignation.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ isActive: "desc" }, { title: "asc" }],
    include: {
      department: { select: { id: true, name: true, code: true } },
      _count: { select: { employees: { where: { deletedAt: null } } } },
    },
  });
  return designations.map((d) => ({
    id: d.id,
    title: d.title,
    level: d.level,
    departmentId: d.departmentId,
    departmentName: d.department?.name ?? null,
    isActive: d.isActive,
    employeesCount: d._count.employees,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  }));
}

export interface DesignationInput {
  title: string;
  level?: string | null;
  departmentId?: string | null;
}

async function assertDepartment(departmentId: string | null | undefined): Promise<void> {
  if (!departmentId) return;
  const department = await prisma.hrDepartment.findUnique({
    where: { id: departmentId },
    select: { id: true },
  });
  if (!department) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "departmentId", message: "Department was not found" },
    ]);
  }
}

export async function createDesignation(actor: SessionUser, input: DesignationInput) {
  requireHrmsAdmin(actor);
  await assertDepartment(input.departmentId);
  const designation = await prisma.hrDesignation.create({
    data: {
      title: input.title.trim(),
      level: blankToNull(input.level) ?? null,
      departmentId: input.departmentId ?? null,
    },
    include: { department: { select: { name: true } } },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.designation.create",
    entity: "HrDesignation",
    entityId: designation.id,
    meta: { title: designation.title },
  });
  return designation;
}

export async function updateDesignation(
  actor: SessionUser,
  id: string,
  input: Partial<DesignationInput> & { isActive?: boolean },
) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrDesignation.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  await assertDepartment(input.departmentId);

  const designation = await prisma.hrDesignation.update({
    where: { id },
    data: {
      title: input.title?.trim(),
      level: blankToNull(input.level),
      departmentId: blankToNull(input.departmentId),
      isActive: input.isActive,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.designation.update",
    entity: "HrDesignation",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });
  return designation;
}

export async function deactivateDesignation(actor: SessionUser, id: string) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrDesignation.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  const designation = await prisma.hrDesignation.update({
    where: { id },
    data: { isActive: false },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.designation.deactivate",
    entity: "HrDesignation",
    entityId: id,
  });
  return { id: designation.id, isActive: designation.isActive };
}
