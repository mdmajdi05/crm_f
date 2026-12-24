import { z } from "zod";

export const employeeStatusEnum = z.enum([
  "DRAFT",
  "ACTIVE",
  "PROBATION",
  "CONFIRMED",
  "ON_LEAVE",
  "SUSPENDED",
  "EXITED",
]);

export const contractTypeEnum = z.enum(["PERMANENT", "CONTRACTOR", "INTERN", "TEMPORARY"]);

export const leaveTypeEnum = z.enum([
  "ANNUAL",
  "SICK",
  "MATERNITY",
  "PATERNITY",
  "COMPASSIONATE",
  "UNPAID",
  "MATERNITY_EXTENSION",
]);

export const attendanceStateEnum = z.enum([
  "PRESENT",
  "ABSENT",
  "LATE",
  "HALF_DAY",
  "REMOTE",
  "ON_LEAVE",
]);

export const documentCategoryEnum = z.enum([
  "ID",
  "CONTRACT",
  "TAX",
  "BANK",
  "EMERGENCY",
  "CERTIFICATE",
  "OTHER",
]);

export const documentVerificationStatusEnum = z.enum([
  "PENDING",
  "VERIFIED",
  "EXPIRED",
  "REJECTED",
]);

export const overtimeStatusEnum = z.enum(["PENDING", "APPROVED", "REJECTED"]);

export const genderEnum = z.enum(["MALE", "FEMALE", "OTHER"]);

/* Employee schemas */

export const emergencyContactRelationshipEnum = z.enum(["SPOUSE", "PARENT", "CHILD", "OTHER"]);

export const employeeCreateSchema = z.object({
  orgDepartmentId: z.string().optional(),
  orgDesignationId: z.string().optional(),
  reportingManagerId: z.string().optional(),
  status: employeeStatusEnum.default("DRAFT"),
  employmentType: contractTypeEnum.default("PERMANENT"),
  employmentStart: z.string().optional(),
  employmentEnd: z.string().optional().nullable(),
  salary: z.number().min(0).optional(),
  currency: z.string().length(3).optional().default("USD"),
  dateOfBirth: z.string().optional(),
  gender: genderEnum.optional(),
  bloodGroup: z.string().max(10).optional(),
  emergencyContactName: z.string().max(120).optional(),
  emergencyContactPhone: z
    .string()
    .regex(/^[\d+\-()\s]+$/, "Enter a valid phone number")
    .optional(),
  emergencyContactRelationship: emergencyContactRelationshipEnum.optional(),
  emergencyContactAddress: z.string().optional(),
  bankAccountName: z.string().max(120).optional(),
  bankAccountNumber: z.string().max(50).optional(),
  bankName: z.string().max(120).optional(),
  bankBranch: z.string().max(80).optional(),
  panNumber: z.string().max(20).optional(),
  aadhaarNumber: z.string().max(50).optional(),
  passportNumber: z.string().max(50).optional(),
  visaStatus: z.string().max(50).optional(),
  workPermitNumber: z.string().max(50).optional(),
  photoPublicId: z.string().optional(),
  hireDate: z.string().optional(),
  confirmationDate: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export type EmployeeCreateValues = z.infer<typeof employeeCreateSchema>;

export const employeeUpdateSchema = z.object({
  status: employeeStatusEnum.optional(),
  employmentType: contractTypeEnum.optional(),
  salary: z.number().min(0).optional(),
  currency: z.string().length(3).optional(),
  hireDate: z.string().optional(),
  confirmationDate: z.string().optional(),
  terminationReason: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export type EmployeeUpdateValues = z.infer<typeof employeeUpdateSchema>;

/* Contract schemas */

export const contractCreateSchema = z.object({
  employeeId: z.string().min(1, "Employee is required"),
  type: contractTypeEnum.optional(),
  title: z.string().min(1, "Title is required").max(200),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().optional(),
  salary: z.number().min(0).optional(),
  currency: z.string().length(3).optional(),
  probationPeriod: z.number().int().min(0).optional(),
});

export type ContractCreateValues = z.infer<typeof contractCreateSchema>;

export const contractUpdateSchema = z.object({
  type: contractTypeEnum.optional(),
  title: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  salary: z.number().min(0).optional(),
  currency: z.string().length(3).optional(),
  probationPeriod: z.number().int().min(0).optional(),
  confirmedDate: z.string().optional(),
  terminationNotice: z.number().int().min(0).optional(),
  terminationDate: z.string().optional(),
  terminationReason: z.string().optional(),
  status: employeeStatusEnum.optional(),
});

export type ContractUpdateValues = z.infer<typeof contractUpdateSchema>;

/* Leave schemas */

export const leaveCreateSchema = z.object({
  employeeId: z.string().min(1, "Employee is required"),
  type: leaveTypeEnum,
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().optional(),
  daysRequested: z.number().int().min(0).optional(),
  reason: z.string().max(500).optional(),
  delegationTo: z.string().max(64).optional(),
});

export type LeaveCreateValues = z.infer<typeof leaveCreateSchema>;

export const leaveUpdateSchema = z.object({
  type: leaveTypeEnum.optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  daysRequested: z.number().int().min(0).optional(),
  reason: z.string().max(500).optional(),
  approvedBy: z.string().optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]).optional(),
  cancelledAt: z.string().optional(),
  cancellationReason: z.string().max(500).optional(),
});

export type LeaveUpdateValues = z.infer<typeof leaveUpdateSchema>;

/* Attendance schemas */

export const attendanceCreateSchema = z.object({
  employeeId: z.string().min(1, "Employee is required"),
  state: attendanceStateEnum,
  date: z.string().min(1, "Date is required"),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  lateMinutes: z.number().int().min(0).optional(),
  earlyMinutes: z.number().int().min(0).optional(),
  workedHours: z.number().min(0).optional(),
  source: z.enum(["MANUAL", "BIOMETRIC", "API_IMPORT", "ROSTER"]).optional(),
  referenceId: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export type AttendanceCreateValues = z.infer<typeof attendanceCreateSchema>;

export const attendanceUpdateSchema = z.object({
  state: attendanceStateEnum.optional(),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  lateMinutes: z.number().int().min(0).optional(),
  earlyMinutes: z.number().int().min(0).optional(),
  workedHours: z.number().min(0).optional(),
  notes: z.string().max(500).optional(),
});

export type AttendanceUpdateValues = z.infer<typeof attendanceUpdateSchema>;

/* Timesheet schemas */

export const timesheetCreateSchema = z.object({
  employeeId: z.string().min(1, "Employee is required"),
  date: z.string().min(1, "Date is required"),
  description: z.string().max(500).optional(),
  hoursWorked: z.number().min(0, "Hours worked must be positive"),
  overtimeHours: z.number().int().min(0).optional(),
});

export type TimesheetCreateValues = z.infer<typeof timesheetCreateSchema>;

export const timesheetUpdateSchema = z.object({
  description: z.string().max(500).optional(),
  hoursWorked: z.number().min(0).optional(),
  overtimeHours: z.number().int().min(0).optional(),
  status: z.enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"]).optional(),
  approvedBy: z.string().optional(),
  approvedAt: z.string().optional(),
});

export type TimesheetUpdateValues = z.infer<typeof timesheetUpdateSchema>;

/* Payroll Export schemas */

export const payrollExportCreateSchema = z.object({
  exportName: z.string().min(1, "Export name is required").max(200),
  exportType: z.enum(["CSV", "XLSX", "PDF"]),
  periodStart: z.string().min(1, "Period start is required"),
  periodEnd: z.string().min(1, "Period end is required"),
  columnConfig: z.record(z.string(), z.unknown()).optional(),
});

export type PayrollExportCreateValues = z.infer<typeof payrollExportCreateSchema>;

export const payrollExportUpdateSchema = z.object({
  exportName: z.string().optional(),
  status: z.enum(["PENDING", "PROCESSING", "COMPLETED", "FAILED"]).optional(),
  fileUrl: z.string().optional(),
  columnConfig: z.record(z.string(), z.unknown()).optional(),
});

export type PayrollExportUpdateValues = z.infer<typeof payrollExportUpdateSchema>;
