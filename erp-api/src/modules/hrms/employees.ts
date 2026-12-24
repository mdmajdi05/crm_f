import type { Prisma } from "@/generated/prisma/client";
import type {
  HrChecklistKind,
  HrContractStatus,
  HrContractType,
  HrDocumentCategory,
  HrEmployeeStatus,
  HrEmploymentType,
} from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { ensureLeaveBalances } from "./leave";
import {
  assertCanManageEmployeeRecord,
  assertEmployeeAccess,
  requireHrms,
  requireHrmsAdmin,
  visibleEmployeeIds,
} from "./policy";
import { canViewEmployeeSensitive, serializeEmployee } from "./serializer";
import { blankToNull, parseDateOnly, parseOptionalDate } from "./utils";

const employeeInclude = {
  department: { select: { id: true, name: true, code: true } },
  designation: { select: { id: true, title: true, level: true } },
  manager: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
  _count: { select: { documents: true, contracts: true, checklistItems: true } },
} satisfies Prisma.HrEmployeeInclude;

const employeeDetailInclude = {
  ...employeeInclude,
  documents: { orderBy: [{ createdAt: "desc" }] },
  contracts: { orderBy: [{ startDate: "desc" }] },
  checklistItems: { orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }] },
  reports: {
    where: { deletedAt: null },
    select: { id: true, firstName: true, lastName: true, employeeCode: true, status: true },
    orderBy: [{ firstName: "asc" }],
  },
} satisfies Prisma.HrEmployeeInclude;

export type EmployeeRow = Prisma.HrEmployeeGetPayload<{ include: typeof employeeInclude }>;
export type EmployeeDetailRow = Prisma.HrEmployeeGetPayload<{
  include: typeof employeeDetailInclude;
}>;

const TRANSITIONS: Record<HrEmployeeStatus, HrEmployeeStatus[]> = {
  DRAFT: ["ACTIVE", "PROBATION", "SUSPENDED", "EXITED"],
  ACTIVE: ["CONFIRMED", "ON_LEAVE", "SUSPENDED", "EXITED"],
  PROBATION: ["ACTIVE", "CONFIRMED", "ON_LEAVE", "SUSPENDED", "EXITED"],
  CONFIRMED: ["ON_LEAVE", "SUSPENDED", "EXITED"],
  ON_LEAVE: ["ACTIVE", "CONFIRMED", "SUSPENDED", "EXITED"],
  SUSPENDED: ["ACTIVE", "PROBATION", "CONFIRMED", "EXITED"],
  EXITED: [],
};

function mapEmployee(row: EmployeeRow, showSensitive: boolean) {
  const base = serializeEmployee(row as unknown as Record<string, unknown>, showSensitive);
  return {
    ...base,
    departmentName: row.department?.name ?? null,
    departmentCode: row.department?.code ?? null,
    designationTitle: row.designation?.title ?? null,
    managerName: row.manager ? `${row.manager.firstName} ${row.manager.lastName}` : null,
    managerCode: row.manager?.employeeCode ?? null,
    documentsCount: row._count.documents,
    contractsCount: row._count.contracts,
    checklistCount: row._count.checklistItems,
  };
}

function mapEmployeeDetail(row: EmployeeDetailRow, showSensitive: boolean) {
  return {
    ...mapEmployee(row as unknown as EmployeeRow, showSensitive),
    documents: row.documents.map(serializeDocument),
    contracts: row.contracts.map(serializeContract),
    checklistItems: row.checklistItems.map(serializeChecklistItem),
    reports: row.reports,
    allowedTransitions: TRANSITIONS[row.status].filter((status) => canTransition(row, status)),
  };
}

function canTransition(from: { status: HrEmployeeStatus }, to: HrEmployeeStatus): boolean {
  return TRANSITIONS[from.status].includes(to);
}

export function serializeDocument(doc: Prisma.HrEmployeeDocumentGetPayload<object>) {
  return {
    id: doc.id,
    employeeId: doc.employeeId,
    name: doc.name,
    category: doc.category,
    fileName: doc.fileName,
    fileUrl: doc.fileUrl,
    version: doc.version,
    expiresAt: doc.expiresAt,
    status: doc.status,
    note: doc.note,
    uploadedById: doc.uploadedById,
    verifiedById: doc.verifiedById,
    verifiedAt: doc.verifiedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function serializeContract(row: Prisma.HrEmployeeContractGetPayload<object>) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    title: row.title,
    type: row.type,
    status: row.status,
    startDate: row.startDate,
    endDate: row.endDate,
    salary: Number(row.salary),
    currency: row.currency,
    probationEndDate: row.probationEndDate,
    attachmentUrl: row.attachmentUrl,
    notes: row.notes,
    renewalOfId: row.renewalOfId,
    createdById: row.createdById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function serializeChecklistItem(row: Prisma.HrChecklistItemGetPayload<object>) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    kind: row.kind,
    title: row.title,
    done: row.done,
    dueDate: row.dueDate,
    completedAt: row.completedAt,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/* ----------------------------------- List ----------------------------------- */

export interface EmployeeListFilters {
  status?: HrEmployeeStatus;
  departmentId?: string;
  designationId?: string;
  managerId?: string;
  employmentType?: HrEmploymentType;
  q?: string;
  sort?: string;
  order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export async function listEmployees(actor: SessionUser, filters: EmployeeListFilters) {
  requireHrms(actor);
  const scope = await visibleEmployeeIds(actor);
  if (scope !== "ALL" && scope.length === 0) {
    return { items: [], meta: { page: filters.page ?? 1, limit: filters.limit ?? 20, total: 0 } };
  }

  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const q = filters.q?.trim();

  const where: Prisma.HrEmployeeWhereInput = {
    deletedAt: null,
    ...(scope === "ALL" ? {} : { id: { in: scope } }),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(filters.designationId ? { designationId: filters.designationId } : {}),
    ...(filters.managerId ? { managerId: filters.managerId } : {}),
    ...(filters.employmentType ? { employmentType: filters.employmentType } : {}),
    ...(q
      ? {
          OR: [
            { firstName: { contains: q, mode: "insensitive" } },
            { lastName: { contains: q, mode: "insensitive" } },
            { employeeCode: { contains: q, mode: "insensitive" } },
            { workEmail: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const order = filters.order ?? "asc";
  let orderBy: Prisma.HrEmployeeOrderByWithRelationInput[];
  switch (filters.sort) {
    case "employeeCode":
      orderBy = [{ employeeCode: order }];
      break;
    case "joinDate":
      orderBy = [{ joinDate: order }];
      break;
    case "status":
      orderBy = [{ status: order }];
      break;
    case "createdAt":
      orderBy = [{ createdAt: order }];
      break;
    default:
      orderBy = [{ firstName: order }, { lastName: order }];
  }

  const [rows, total] = await Promise.all([
    prisma.hrEmployee.findMany({
      where,
      include: employeeInclude,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.hrEmployee.count({ where }),
  ]);

  const items = rows.map((row) =>
    mapEmployee(row, canViewEmployeeSensitive(actor, { userId: row.userId })),
  );
  return { items, meta: { page, limit, total } };
}

/* ---------------------------------- Detail ---------------------------------- */

export async function getEmployee(actor: SessionUser, id: string) {
  requireHrms(actor);
  await assertEmployeeAccess(actor, id);
  await expireDocuments();
  const employee = await prisma.hrEmployee.findFirst({
    where: { id, deletedAt: null },
    include: employeeDetailInclude,
  });
  if (!employee) throw new ApiError(404, "NOT_FOUND");
  return mapEmployeeDetail(employee, canViewEmployeeSensitive(actor, { userId: employee.userId }));
}

async function expireDocuments() {
  await prisma.hrEmployeeDocument.updateMany({
    where: {
      expiresAt: { lt: new Date() },
      status: { in: ["PENDING", "VERIFIED"] },
    },
    data: { status: "EXPIRED" },
  });
}

/* ---------------------------------- Create ---------------------------------- */

export interface CreateEmployeeInput {
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  personalEmail?: string | null;
  phone?: string | null;
  altPhone?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  maritalStatus?: string | null;
  bloodGroup?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  emergencyContactName?: string | null;
  emergencyRelation?: string | null;
  emergencyContactPhone?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  taxId?: string | null;
  nationalId?: string | null;
  photoUrl?: string | null;
  userId?: string | null;
  departmentId?: string | null;
  designationId?: string | null;
  managerId?: string | null;
  location?: string;
  employmentType?: HrEmploymentType;
  status?: "DRAFT" | "ACTIVE" | "PROBATION" | "CONFIRMED";
  joinDate: string;
  probationEndDate?: string | null;
  confirmationDate?: string | null;
  notes?: string | null;
}

async function assertEmployeeReferences(input: {
  departmentId?: string | null;
  designationId?: string | null;
  managerId?: string | null;
  userId?: string | null;
}) {
  if (input.departmentId) {
    const department = await prisma.hrDepartment.findUnique({
      where: { id: input.departmentId },
      select: { id: true },
    });
    if (!department) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "departmentId", message: "Department was not found" },
      ]);
    }
  }
  if (input.designationId) {
    const designation = await prisma.hrDesignation.findUnique({
      where: { id: input.designationId },
      select: { id: true },
    });
    if (!designation) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "designationId", message: "Designation was not found" },
      ]);
    }
  }
  if (input.managerId) {
    const manager = await prisma.hrEmployee.findFirst({
      where: { id: input.managerId, deletedAt: null },
      select: { id: true },
    });
    if (!manager) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "managerId", message: "Reporting manager was not found" },
      ]);
    }
  }
  if (input.userId) {
    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, status: true },
    });
    if (!user || user.status === "DISABLED") {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "userId", message: "Linked user was not found" },
      ]);
    }
  }
}

async function assertManagerNotSelfOrCycle(
  employeeId: string | null,
  managerId: string | null | undefined,
) {
  if (!managerId) return;
  if (managerId === employeeId) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "managerId", message: "An employee cannot report to themselves" },
    ]);
  }
  if (!employeeId) return;
  let cursor: string | null | undefined = managerId;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === employeeId) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "managerId", message: "Reporting hierarchy would contain a cycle" },
      ]);
    }
    if (seen.has(cursor)) break;
    seen.add(cursor);
    const next: { managerId: string | null } | null = await prisma.hrEmployee.findUnique({
      where: { id: cursor },
      select: { managerId: true },
    });
    cursor = next?.managerId ?? null;
  }
}

async function assertUniqueEmployeeFields(
  input: {
    employeeCode?: string;
    workEmail?: string;
    userId?: string | null;
  },
  excludeId?: string,
) {
  const errors: Array<{ field: string; message: string }> = [];
  if (input.employeeCode) {
    const existing = await prisma.hrEmployee.findFirst({
      where: {
        employeeCode: { equals: input.employeeCode, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      errors.push({ field: "employeeCode", message: "Employee code is already in use" });
    }
  }
  if (input.workEmail) {
    const existing = await prisma.hrEmployee.findFirst({
      where: {
        workEmail: { equals: input.workEmail.toLowerCase(), mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      errors.push({ field: "workEmail", message: "Work email is already in use" });
    }
  }
  if (input.userId) {
    const existing = await prisma.hrEmployee.findFirst({
      where: {
        userId: input.userId,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      errors.push({ field: "userId", message: "This user is already linked to another employee" });
    }
  }
  if (errors.length > 0) throw new ApiError(422, "VALIDATION_ERROR", errors);
}

export async function createEmployee(actor: SessionUser, input: CreateEmployeeInput) {
  requireHrmsAdmin(actor);
  const code = input.employeeCode.trim().toUpperCase();
  const workEmail = input.workEmail.trim().toLowerCase();
  await assertUniqueEmployeeFields({
    employeeCode: code,
    workEmail,
    userId: input.userId ?? null,
  });
  await assertEmployeeReferences(input);

  const joinDate = parseDateOnly(input.joinDate, "joinDate");
  const status = input.status ?? "DRAFT";

  const employee = await prisma.hrEmployee.create({
    data: {
      employeeCode: code,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      workEmail,
      personalEmail: blankToNull(input.personalEmail)?.toLowerCase() ?? null,
      phone: blankToNull(input.phone) ?? null,
      altPhone: blankToNull(input.altPhone) ?? null,
      dateOfBirth: parseOptionalDate(input.dateOfBirth, "dateOfBirth") ?? null,
      gender: blankToNull(input.gender) ?? null,
      maritalStatus: blankToNull(input.maritalStatus) ?? null,
      bloodGroup: blankToNull(input.bloodGroup) ?? null,
      addressLine1: blankToNull(input.addressLine1) ?? null,
      addressLine2: blankToNull(input.addressLine2) ?? null,
      city: blankToNull(input.city) ?? null,
      state: blankToNull(input.state) ?? null,
      postalCode: blankToNull(input.postalCode) ?? null,
      country: blankToNull(input.country) ?? null,
      emergencyContactName: blankToNull(input.emergencyContactName) ?? null,
      emergencyRelation: blankToNull(input.emergencyRelation) ?? null,
      emergencyContactPhone: blankToNull(input.emergencyContactPhone) ?? null,
      bankName: blankToNull(input.bankName) ?? null,
      bankAccountNumber: blankToNull(input.bankAccountNumber) ?? null,
      bankIfsc: blankToNull(input.bankIfsc)?.toUpperCase() ?? null,
      taxId: blankToNull(input.taxId) ?? null,
      nationalId: blankToNull(input.nationalId) ?? null,
      photoUrl: blankToNull(input.photoUrl) ?? null,
      userId: input.userId ?? null,
      departmentId: input.departmentId ?? null,
      designationId: input.designationId ?? null,
      managerId: input.managerId ?? null,
      location: input.location?.trim() || "London",
      employmentType: input.employmentType ?? "FULL_TIME",
      status,
      joinDate,
      probationEndDate: parseOptionalDate(input.probationEndDate, "probationEndDate") ?? null,
      confirmationDate: parseOptionalDate(input.confirmationDate, "confirmationDate") ?? null,
      notes: blankToNull(input.notes) ?? null,
      createdById: actor.id,
      updatedById: actor.id,
    },
    include: employeeInclude,
  });

  if (status === "ACTIVE" || status === "PROBATION" || status === "CONFIRMED") {
    await ensureLeaveBalances(employee.id, joinDate.getUTCFullYear());
  }

  await audit({
    actorId: actor.id,
    action: "hrms.employee.create",
    entity: "HrEmployee",
    entityId: employee.id,
    meta: { employeeCode: employee.employeeCode, status: employee.status },
  });

  return mapEmployee(employee, true);
}

/* ---------------------------------- Update ---------------------------------- */

export interface UpdateEmployeeInput extends Partial<CreateEmployeeInput> {
  location?: string;
}

const RESTRICTED_UPDATE_FIELDS: Array<keyof UpdateEmployeeInput> = [
  "employeeCode",
  "firstName",
  "lastName",
  "workEmail",
  "userId",
  "departmentId",
  "designationId",
  "managerId",
  "location",
  "employmentType",
  "joinDate",
  "probationEndDate",
  "confirmationDate",
  "notes",
  "photoUrl",
];

export async function updateEmployee(actor: SessionUser, id: string, input: UpdateEmployeeInput) {
  requireHrms(actor);
  const existing = await prisma.hrEmployee.findFirst({ where: { id, deletedAt: null } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  await assertCanManageEmployeeRecord(actor, existing);

  const isAdmin =
    actor.isSuperAdmin || actor.memberships.some((m) => m.module === "HRMS" && m.role === "ADMIN");
  if (!isAdmin) {
    const touched = RESTRICTED_UPDATE_FIELDS.filter(
      (field) =>
        input[field] !== undefined && input[field] !== existing[field as keyof typeof existing],
    );
    if (touched.length > 0) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        touched.map((field) => ({ field })),
      );
    }
  }

  if (input.managerId !== undefined) {
    await assertEmployeeReferences({ managerId: input.managerId });
    await assertManagerNotSelfOrCycle(id, input.managerId);
  }
  await assertEmployeeReferences({
    departmentId: input.departmentId,
    designationId: input.designationId,
    userId: input.userId,
  });
  await assertUniqueEmployeeFields(
    {
      employeeCode: input.employeeCode ? input.employeeCode.trim().toUpperCase() : undefined,
      workEmail: input.workEmail ? input.workEmail.trim().toLowerCase() : undefined,
      userId: input.userId,
    },
    id,
  );

  const updated = await prisma.hrEmployee.update({
    where: { id },
    data: {
      employeeCode: input.employeeCode ? input.employeeCode.trim().toUpperCase() : undefined,
      firstName: input.firstName?.trim(),
      lastName: input.lastName?.trim(),
      workEmail: input.workEmail?.trim().toLowerCase(),
      personalEmail:
        input.personalEmail !== undefined
          ? (blankToNull(input.personalEmail)?.toLowerCase() ?? null)
          : undefined,
      phone: input.phone !== undefined ? (blankToNull(input.phone) ?? null) : undefined,
      altPhone: input.altPhone !== undefined ? (blankToNull(input.altPhone) ?? null) : undefined,
      dateOfBirth:
        input.dateOfBirth !== undefined
          ? (parseOptionalDate(input.dateOfBirth, "dateOfBirth") ?? null)
          : undefined,
      gender: input.gender !== undefined ? (blankToNull(input.gender) ?? null) : undefined,
      maritalStatus:
        input.maritalStatus !== undefined ? (blankToNull(input.maritalStatus) ?? null) : undefined,
      bloodGroup:
        input.bloodGroup !== undefined ? (blankToNull(input.bloodGroup) ?? null) : undefined,
      addressLine1:
        input.addressLine1 !== undefined ? (blankToNull(input.addressLine1) ?? null) : undefined,
      addressLine2:
        input.addressLine2 !== undefined ? (blankToNull(input.addressLine2) ?? null) : undefined,
      city: input.city !== undefined ? (blankToNull(input.city) ?? null) : undefined,
      state: input.state !== undefined ? (blankToNull(input.state) ?? null) : undefined,
      postalCode:
        input.postalCode !== undefined ? (blankToNull(input.postalCode) ?? null) : undefined,
      country: input.country !== undefined ? (blankToNull(input.country) ?? null) : undefined,
      emergencyContactName:
        input.emergencyContactName !== undefined
          ? (blankToNull(input.emergencyContactName) ?? null)
          : undefined,
      emergencyRelation:
        input.emergencyRelation !== undefined
          ? (blankToNull(input.emergencyRelation) ?? null)
          : undefined,
      emergencyContactPhone:
        input.emergencyContactPhone !== undefined
          ? (blankToNull(input.emergencyContactPhone) ?? null)
          : undefined,
      bankName: input.bankName !== undefined ? (blankToNull(input.bankName) ?? null) : undefined,
      bankAccountNumber:
        input.bankAccountNumber !== undefined
          ? (blankToNull(input.bankAccountNumber) ?? null)
          : undefined,
      bankIfsc:
        input.bankIfsc !== undefined
          ? (blankToNull(input.bankIfsc)?.toUpperCase() ?? null)
          : undefined,
      taxId: input.taxId !== undefined ? (blankToNull(input.taxId) ?? null) : undefined,
      nationalId:
        input.nationalId !== undefined ? (blankToNull(input.nationalId) ?? null) : undefined,
      photoUrl: input.photoUrl !== undefined ? (blankToNull(input.photoUrl) ?? null) : undefined,
      userId: input.userId !== undefined ? input.userId : undefined,
      departmentId: input.departmentId !== undefined ? input.departmentId : undefined,
      designationId: input.designationId !== undefined ? input.designationId : undefined,
      managerId: input.managerId !== undefined ? input.managerId : undefined,
      location: input.location?.trim(),
      employmentType: input.employmentType,
      joinDate:
        input.joinDate !== undefined ? parseDateOnly(input.joinDate, "joinDate") : undefined,
      probationEndDate:
        input.probationEndDate !== undefined
          ? (parseOptionalDate(input.probationEndDate, "probationEndDate") ?? null)
          : undefined,
      confirmationDate:
        input.confirmationDate !== undefined
          ? (parseOptionalDate(input.confirmationDate, "confirmationDate") ?? null)
          : undefined,
      notes: input.notes !== undefined ? (blankToNull(input.notes) ?? null) : undefined,
      updatedById: actor.id,
    },
    include: employeeInclude,
  });

  await audit({
    actorId: actor.id,
    action: "hrms.employee.update",
    entity: "HrEmployee",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });

  return mapEmployee(updated, canViewEmployeeSensitive(actor, { userId: updated.userId }));
}

/* ------------------------------- State changes ------------------------------ */

export async function changeEmployeeStatus(
  actor: SessionUser,
  id: string,
  input: { status: HrEmployeeStatus; exitDate?: string | null; exitReason?: string | null },
) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrEmployee.findFirst({ where: { id, deletedAt: null } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  if (existing.status === input.status)
    return mapEmployee(
      await prisma.hrEmployee.findUniqueOrThrow({ where: { id }, include: employeeInclude }),
      true,
    );
  if (!canTransition(existing, input.status)) {
    throw new ApiError(409, "INVALID_TRANSITION", [
      { from: existing.status, to: input.status, allowed: TRANSITIONS[existing.status] },
    ]);
  }

  const data: Prisma.HrEmployeeUpdateInput = {
    status: input.status,
    updatedById: actor.id,
  };
  if (input.status === "EXITED") {
    data.exitDate =
      parseOptionalDate(input.exitDate, "exitDate") ?? existing.exitDate ?? new Date();
    data.exitReason = blankToNull(input.exitReason) ?? existing.exitReason ?? null;
  }
  if (input.status === "CONFIRMED") {
    data.confirmationDate = existing.confirmationDate ?? new Date();
  }

  const updated = await prisma.hrEmployee.update({
    where: { id },
    data,
    include: employeeInclude,
  });

  if (
    existing.status === "DRAFT" &&
    (input.status === "ACTIVE" || input.status === "PROBATION" || input.status === "CONFIRMED")
  ) {
    await ensureLeaveBalances(id, new Date().getUTCFullYear());
  }

  await audit({
    actorId: actor.id,
    action: "hrms.employee.status",
    entity: "HrEmployee",
    entityId: id,
    meta: { from: existing.status, to: input.status },
  });

  return mapEmployee(updated, true);
}

export async function deleteEmployee(actor: SessionUser, id: string) {
  requireHrmsAdmin(actor);
  const existing = await prisma.hrEmployee.findFirst({ where: { id, deletedAt: null } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");
  await prisma.hrEmployee.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      status: "EXITED",
      exitDate: existing.exitDate ?? new Date(),
      exitReason: existing.exitReason ?? "Record archived",
      updatedById: actor.id,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.employee.delete",
    entity: "HrEmployee",
    entityId: id,
    meta: { employeeCode: existing.employeeCode },
  });
  return { id };
}

/* -------------------------------- Documents --------------------------------- */

async function assertEmployeeExists(id: string) {
  const employee = await prisma.hrEmployee.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, userId: true },
  });
  if (!employee) throw new ApiError(404, "NOT_FOUND");
  return employee;
}

export async function listDocuments(actor: SessionUser, employeeId: string) {
  requireHrms(actor);
  await assertEmployeeAccess(actor, employeeId);
  await expireDocuments();
  const docs = await prisma.hrEmployeeDocument.findMany({
    where: { employeeId },
    orderBy: [{ createdAt: "desc" }],
  });
  return docs.map(serializeDocument);
}

export interface CreateDocumentInput {
  name: string;
  category: HrDocumentCategory;
  fileName: string;
  fileUrl: string;
  expiresAt?: string | null;
  note?: string | null;
}

export async function createDocument(
  actor: SessionUser,
  employeeId: string,
  input: CreateDocumentInput,
) {
  requireHrms(actor);
  const employee = await assertEmployeeExists(employeeId);
  await assertCanManageEmployeeRecord(actor, employee);

  const latest = await prisma.hrEmployeeDocument.findFirst({
    where: { employeeId, name: input.name.trim() },
    orderBy: { version: "desc" },
    select: { version: true },
  });

  const doc = await prisma.hrEmployeeDocument.create({
    data: {
      employeeId,
      name: input.name.trim(),
      category: input.category,
      fileName: input.fileName.trim(),
      fileUrl: input.fileUrl.trim(),
      version: (latest?.version ?? 0) + 1,
      expiresAt: parseOptionalDate(input.expiresAt, "expiresAt") ?? null,
      note: blankToNull(input.note) ?? null,
      uploadedById: actor.id,
    },
  });

  await audit({
    actorId: actor.id,
    action: "hrms.document.upload",
    entity: "HrEmployeeDocument",
    entityId: doc.id,
    meta: { employeeId, category: doc.category, version: doc.version },
  });
  return serializeDocument(doc);
}

export async function updateDocument(
  actor: SessionUser,
  employeeId: string,
  docId: string,
  input: {
    status?: "PENDING" | "VERIFIED" | "REJECTED" | "EXPIRED";
    note?: string | null;
    expiresAt?: string | null;
  },
) {
  requireHrmsAdmin(actor);
  const doc = await prisma.hrEmployeeDocument.findFirst({
    where: { id: docId, employeeId },
  });
  if (!doc) throw new ApiError(404, "NOT_FOUND");

  const updated = await prisma.hrEmployeeDocument.update({
    where: { id: docId },
    data: {
      status: input.status,
      note: input.note !== undefined ? (blankToNull(input.note) ?? null) : undefined,
      expiresAt:
        input.expiresAt !== undefined
          ? (parseOptionalDate(input.expiresAt, "expiresAt") ?? null)
          : undefined,
      verifiedById:
        input.status === "VERIFIED" || input.status === "REJECTED" ? actor.id : undefined,
      verifiedAt:
        input.status === "VERIFIED" || input.status === "REJECTED" ? new Date() : undefined,
    },
  });

  await audit({
    actorId: actor.id,
    action: "hrms.document.review",
    entity: "HrEmployeeDocument",
    entityId: docId,
    meta: { employeeId, status: updated.status },
  });
  return serializeDocument(updated);
}

export async function deleteDocument(actor: SessionUser, employeeId: string, docId: string) {
  requireHrmsAdmin(actor);
  const doc = await prisma.hrEmployeeDocument.findFirst({ where: { id: docId, employeeId } });
  if (!doc) throw new ApiError(404, "NOT_FOUND");
  await prisma.hrEmployeeDocument.delete({ where: { id: docId } });
  await audit({
    actorId: actor.id,
    action: "hrms.document.delete",
    entity: "HrEmployeeDocument",
    entityId: docId,
    meta: { employeeId },
  });
  return { id: docId };
}

/* -------------------------------- Contracts --------------------------------- */

export async function listContracts(actor: SessionUser, employeeId: string) {
  requireHrms(actor);
  await assertEmployeeAccess(actor, employeeId);
  const contracts = await prisma.hrEmployeeContract.findMany({
    where: { employeeId },
    orderBy: [{ startDate: "desc" }],
  });
  return contracts.map(serializeContract);
}

export interface CreateContractInput {
  title: string;
  type: HrContractType;
  startDate: string;
  endDate?: string | null;
  salary: number;
  currency?: string;
  probationEndDate?: string | null;
  attachmentUrl?: string | null;
  notes?: string | null;
  renewalOfId?: string | null;
}

function assertContractDates(start: Date, end: Date | null, probationEnd: Date | null) {
  const errors: Array<{ field: string; message: string }> = [];
  if (end && end.getTime() < start.getTime()) {
    errors.push({ field: "endDate", message: "End date must be on or after the start date" });
  }
  if (probationEnd) {
    if (probationEnd.getTime() < start.getTime()) {
      errors.push({
        field: "probationEndDate",
        message: "Probation end must be on or after the start date",
      });
    }
    if (end && probationEnd.getTime() > end.getTime()) {
      errors.push({
        field: "probationEndDate",
        message: "Probation end must be on or before the contract end date",
      });
    }
  }
  if (errors.length > 0) throw new ApiError(422, "VALIDATION_ERROR", errors);
}

async function assertNoActiveOverlap(
  employeeId: string,
  start: Date,
  end: Date | null,
  excludeId?: string,
) {
  const overlapping = await prisma.hrEmployeeContract.findFirst({
    where: {
      employeeId,
      status: "ACTIVE",
      ...(excludeId ? { id: { not: excludeId } } : {}),
      startDate: { lte: end ?? new Date("9999-12-31") },
      OR: [{ endDate: null }, { endDate: { gte: start } }],
    },
    select: { id: true, title: true, startDate: true, endDate: true },
  });
  if (overlapping) {
    throw new ApiError(422, "CONTRACT_OVERLAP", [
      {
        field: "startDate",
        message: "An active contract already covers this period",
        conflictId: overlapping.id,
      },
    ]);
  }
}

export async function createContract(
  actor: SessionUser,
  employeeId: string,
  input: CreateContractInput,
) {
  requireHrmsAdmin(actor);
  const employee = await assertEmployeeExists(employeeId);
  const start = parseDateOnly(input.startDate, "startDate");
  const end = parseOptionalDate(input.endDate, "endDate") ?? null;
  const probationEnd = parseOptionalDate(input.probationEndDate, "probationEndDate") ?? null;
  assertContractDates(start, end, probationEnd);

  if (input.renewalOfId) {
    const previous = await prisma.hrEmployeeContract.findFirst({
      where: { id: input.renewalOfId, employeeId },
    });
    if (!previous) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "renewalOfId", message: "Renewed contract was not found for this employee" },
      ]);
    }
  }

  const contract = await prisma.$transaction(async (tx) => {
    const overlap = await tx.hrEmployeeContract.findFirst({
      where: {
        employeeId,
        status: "ACTIVE",
        startDate: { lte: end ?? new Date("9999-12-31") },
        OR: [{ endDate: null }, { endDate: { gte: start } }],
      },
      select: { id: true },
    });
    if (overlap) {
      throw new ApiError(422, "CONTRACT_OVERLAP", [
        {
          field: "startDate",
          message: "An active contract already covers this period",
          conflictId: overlap.id,
        },
      ]);
    }
    if (input.renewalOfId) {
      await tx.hrEmployeeContract.update({
        where: { id: input.renewalOfId },
        data: { status: "RENEWED", updatedById: actor.id },
      });
    }
    return tx.hrEmployeeContract.create({
      data: {
        employeeId,
        title: input.title.trim(),
        type: input.type,
        status: "ACTIVE",
        startDate: start,
        endDate: end,
        salary: input.salary,
        currency: input.currency?.trim().toUpperCase() || "INR",
        probationEndDate: probationEnd,
        attachmentUrl: blankToNull(input.attachmentUrl) ?? null,
        notes: blankToNull(input.notes) ?? null,
        renewalOfId: input.renewalOfId ?? null,
        createdById: actor.id,
        updatedById: actor.id,
      },
    });
  });

  // Update probation details on the employee record when relevant.
  if (probationEnd && input.type === "PROBATION" && employee.id) {
    await prisma.hrEmployee.update({
      where: { id: employee.id },
      data: { probationEndDate: probationEnd, status: "PROBATION", updatedById: actor.id },
    });
  }

  await audit({
    actorId: actor.id,
    action: "hrms.contract.create",
    entity: "HrEmployeeContract",
    entityId: contract.id,
    meta: { employeeId, type: contract.type, renewal: Boolean(input.renewalOfId) },
  });
  return serializeContract(contract);
}

export async function updateContract(
  actor: SessionUser,
  employeeId: string,
  contractId: string,
  input: {
    title?: string;
    type?: HrContractType;
    status?: HrContractStatus;
    startDate?: string;
    endDate?: string | null;
    salary?: number;
    currency?: string;
    probationEndDate?: string | null;
    attachmentUrl?: string | null;
    notes?: string | null;
  },
) {
  requireHrmsAdmin(actor);
  const contract = await prisma.hrEmployeeContract.findFirst({
    where: { id: contractId, employeeId },
  });
  if (!contract) throw new ApiError(404, "NOT_FOUND");

  const start =
    input.startDate !== undefined
      ? parseDateOnly(input.startDate, "startDate")
      : contract.startDate;
  const end =
    input.endDate !== undefined
      ? (parseOptionalDate(input.endDate, "endDate") ?? null)
      : contract.endDate;
  const probationEnd =
    input.probationEndDate !== undefined
      ? (parseOptionalDate(input.probationEndDate, "probationEndDate") ?? null)
      : contract.probationEndDate;
  assertContractDates(start, end, probationEnd);

  const nextStatus = input.status ?? contract.status;
  if (nextStatus === "ACTIVE") {
    await assertNoActiveOverlap(employeeId, start, end, contractId);
  }

  const updated = await prisma.hrEmployeeContract.update({
    where: { id: contractId },
    data: {
      title: input.title?.trim(),
      type: input.type,
      status: input.status,
      startDate: input.startDate !== undefined ? start : undefined,
      endDate: input.endDate !== undefined ? end : undefined,
      salary: input.salary,
      currency: input.currency?.trim().toUpperCase(),
      probationEndDate: input.probationEndDate !== undefined ? probationEnd : undefined,
      attachmentUrl:
        input.attachmentUrl !== undefined ? (blankToNull(input.attachmentUrl) ?? null) : undefined,
      notes: input.notes !== undefined ? (blankToNull(input.notes) ?? null) : undefined,
      updatedById: actor.id,
    },
  });

  await audit({
    actorId: actor.id,
    action: "hrms.contract.update",
    entity: "HrEmployeeContract",
    entityId: contractId,
    meta: { employeeId, status: updated.status, fields: Object.keys(input) },
  });
  return serializeContract(updated);
}

/* -------------------------------- Checklists -------------------------------- */

export async function listChecklistItems(actor: SessionUser, employeeId: string) {
  requireHrms(actor);
  await assertEmployeeAccess(actor, employeeId);
  const items = await prisma.hrChecklistItem.findMany({
    where: { employeeId },
    orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return items.map(serializeChecklistItem);
}

export async function createChecklistItem(
  actor: SessionUser,
  employeeId: string,
  input: { kind: HrChecklistKind; title: string; dueDate?: string | null; sortOrder?: number },
) {
  requireHrmsAdmin(actor);
  await assertEmployeeExists(employeeId);
  const item = await prisma.hrChecklistItem.create({
    data: {
      employeeId,
      kind: input.kind,
      title: input.title.trim(),
      dueDate: parseOptionalDate(input.dueDate, "dueDate") ?? null,
      sortOrder: input.sortOrder ?? 0,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.checklist.create",
    entity: "HrChecklistItem",
    entityId: item.id,
    meta: { employeeId, kind: item.kind },
  });
  return serializeChecklistItem(item);
}

export async function updateChecklistItem(
  actor: SessionUser,
  employeeId: string,
  itemId: string,
  input: { done?: boolean; title?: string; dueDate?: string | null },
) {
  requireHrms(actor);
  const employee = await assertEmployeeExists(employeeId);
  await assertCanManageEmployeeRecord(actor, employee);
  const item = await prisma.hrChecklistItem.findFirst({ where: { id: itemId, employeeId } });
  if (!item) throw new ApiError(404, "NOT_FOUND");

  const updated = await prisma.hrChecklistItem.update({
    where: { id: itemId },
    data: {
      done: input.done,
      title: input.title?.trim(),
      dueDate:
        input.dueDate !== undefined
          ? (parseOptionalDate(input.dueDate, "dueDate") ?? null)
          : undefined,
      completedAt: input.done === true ? new Date() : input.done === false ? null : undefined,
    },
  });
  await audit({
    actorId: actor.id,
    action: "hrms.checklist.update",
    entity: "HrChecklistItem",
    entityId: itemId,
    meta: { employeeId, done: updated.done },
  });
  return serializeChecklistItem(updated);
}

export async function deleteChecklistItem(actor: SessionUser, employeeId: string, itemId: string) {
  requireHrmsAdmin(actor);
  const item = await prisma.hrChecklistItem.findFirst({ where: { id: itemId, employeeId } });
  if (!item) throw new ApiError(404, "NOT_FOUND");
  await prisma.hrChecklistItem.delete({ where: { id: itemId } });
  await audit({
    actorId: actor.id,
    action: "hrms.checklist.delete",
    entity: "HrChecklistItem",
    entityId: itemId,
    meta: { employeeId },
  });
  return { id: itemId };
}
