export type HrEmployeeStatus =
  "DRAFT" | "ACTIVE" | "PROBATION" | "CONFIRMED" | "ON_LEAVE" | "SUSPENDED" | "EXITED";

export type HrEmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERN" | "CONSULTANT";

export type HrDocumentCategory =
  "ID_PROOF" | "CONTRACT" | "EDUCATION" | "MEDICAL" | "BANK" | "TAX" | "OTHER";

export type HrDocumentStatus = "PENDING" | "VERIFIED" | "REJECTED" | "EXPIRED";

export type HrContractType =
  "PERMANENT" | "FIXED_TERM" | "PROBATION" | "INTERNSHIP" | "CONSULTANCY";

export type HrContractStatus = "DRAFT" | "ACTIVE" | "EXPIRED" | "TERMINATED" | "RENEWED";

export type HrChecklistKind = "ONBOARDING" | "OFFBOARDING";

export type HrLeaveRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export type HrAttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "HALF_DAY" | "REMOTE" | "ON_LEAVE";

export type HrAttendanceSource = "MANUAL" | "BIOMETRIC" | "API";

export type HrRegularizationStatus = "PENDING" | "APPROVED" | "REJECTED";

export type HrTimesheetStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";

export type HrExportFormat = "CSV" | "XLSX";

export interface HrDashboard {
  headcount: number;
  activeCount: number;
  onProbationCount: number;
  exitedCount: number;
  departmentCount: number;
  pendingLeaveCount: number;
  pendingRegularizationCount: number;
  submittedTimesheetsCount: number;
  todayPresent: number;
  todayOnLeave: number;
  upcomingHolidays: Array<{ id: string; name: string; date: string; location: string }>;
  probationEndingSoon: Array<{
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    probationEndDate: string;
  }>;
  recentHires: Array<{
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    joinDate: string;
    status: HrEmployeeStatus;
    designation: { title: string } | null;
  }>;
  statusBreakdown: Array<{ status: HrEmployeeStatus; count: number }>;
  departmentBreakdown: Array<{
    departmentId: string | null;
    departmentName: string;
    count: number;
  }>;
  myEmployeeId: string | null;
}

export interface HrDepartment {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  headEmployeeId?: string | null;
  isActive: boolean;
  employeesCount: number;
  designationsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface HrDesignation {
  id: string;
  title: string;
  level?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  isActive: boolean;
  employeesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface HrEmployee {
  id: string;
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
  location: string;
  employmentType: HrEmploymentType;
  status: HrEmployeeStatus;
  joinDate: string;
  probationEndDate?: string | null;
  confirmationDate?: string | null;
  exitDate?: string | null;
  exitReason?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  departmentName?: string | null;
  departmentCode?: string | null;
  designationTitle?: string | null;
  managerName?: string | null;
  managerCode?: string | null;
  documentsCount: number;
  contractsCount: number;
  checklistCount: number;
  sensitiveMasked: boolean;
}

export interface HrEmployeeDocument {
  id: string;
  employeeId: string;
  name: string;
  category: HrDocumentCategory;
  fileName: string;
  fileUrl: string;
  version: number;
  expiresAt?: string | null;
  status: HrDocumentStatus;
  note?: string | null;
  uploadedById?: string | null;
  verifiedById?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HrContract {
  id: string;
  employeeId: string;
  title: string;
  type: HrContractType;
  status: HrContractStatus;
  startDate: string;
  endDate?: string | null;
  salary: number;
  currency: string;
  probationEndDate?: string | null;
  attachmentUrl?: string | null;
  notes?: string | null;
  renewalOfId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HrChecklistItem {
  id: string;
  employeeId: string;
  kind: HrChecklistKind;
  title: string;
  done: boolean;
  dueDate?: string | null;
  completedAt?: string | null;
  sortOrder: number;
}

export interface HrEmployeeDetail extends HrEmployee {
  documents: HrEmployeeDocument[];
  contracts: HrContract[];
  checklistItems: HrChecklistItem[];
  reports: Array<{
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    status: HrEmployeeStatus;
  }>;
  allowedTransitions: HrEmployeeStatus[];
}

export interface HrLeaveType {
  id: string;
  code: string;
  name: string;
  annualQuota: number;
  carryForwardMax: number;
  maxConsecutiveDays?: number | null;
  requiresDocument: boolean;
  isPaid: boolean;
  isActive: boolean;
}

export interface HrHoliday {
  id: string;
  name: string;
  date: string;
  location: string;
  createdAt: string;
}

export interface HrLeaveBalance {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  leaveTypeId: string;
  leaveTypeName: string;
  leaveTypeCode: string;
  isPaid: boolean;
  year: number;
  entitled: number;
  carriedForward: number;
  adjusted: number;
  used: number;
  available: number;
}

export interface HrLeaveApproval {
  id: string;
  level: number;
  approverId?: string | null;
  approverName?: string | null;
  decision: "PENDING" | "APPROVED" | "REJECTED";
  comment?: string | null;
  decidedAt?: string | null;
}

export interface HrLeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  leaveTypeId: string;
  leaveTypeName: string;
  leaveTypeCode: string;
  isPaid: boolean;
  startDate: string;
  endDate: string;
  days: number;
  reason?: string | null;
  status: HrLeaveRequestStatus;
  currentLevel: number;
  totalLevels: number;
  createdById?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
  approvals: HrLeaveApproval[];
}

export interface HrShift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  weeklyOffDays: number[];
  isActive: boolean;
}

export interface HrRosterEntry {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  shiftId: string;
  shiftName: string;
  shiftStart: string;
  shiftEnd: string;
  date: string;
  note?: string | null;
}

export interface HrAttendance {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  date: string;
  status: HrAttendanceStatus;
  checkIn?: string | null;
  checkOut?: string | null;
  lateMinutes: number;
  source: HrAttendanceSource;
  note?: string | null;
  recordedById?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HrRegularization {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  date: string;
  requestedStatus: HrAttendanceStatus;
  reason: string;
  status: HrRegularizationStatus;
  reviewedById?: string | null;
  reviewNote?: string | null;
  decidedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HrTimesheetEntry {
  id: string;
  workDate: string;
  project?: string | null;
  task?: string | null;
  hours: number;
  overtimeHours: number;
  description?: string | null;
}

export interface HrTimesheetEntryInput {
  workDate: string;
  project?: string | null;
  task?: string | null;
  hours: number;
  overtimeHours?: number;
  description?: string | null;
}

export interface HrTimesheet {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  weekStart: string;
  status: HrTimesheetStatus;
  submittedAt?: string | null;
  approvedById?: string | null;
  approvedAt?: string | null;
  reviewNote?: string | null;
  totalHours: number;
  overtimeHours: number;
  createdAt: string;
  updatedAt: string;
  entries: HrTimesheetEntry[];
}

export interface HrExportTemplate {
  id: string;
  name: string;
  format: HrExportFormat;
  columns: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HrPayrollExport {
  id: string;
  templateId?: string | null;
  format: HrExportFormat;
  periodStart: string;
  periodEnd: string;
  columns: string[];
  fileName: string;
  rowCount: number;
  status: "COMPLETED" | "FAILED";
  contentEncoding: "utf8" | "base64";
  content?: string;
  createdAt: string;
}

export interface HrReportSummary {
  from: string;
  to: string;
  statusBreakdown: Array<{ status: HrEmployeeStatus; count: number }>;
  departmentHeadcount: Array<{
    departmentId: string | null;
    departmentName: string;
    count: number;
  }>;
  attendanceBreakdown: Array<{ status: HrAttendanceStatus; count: number }>;
  leaveBreakdown: Array<{ status: HrLeaveRequestStatus; count: number; days: number }>;
  timesheetBreakdown: Array<{ status: HrTimesheetStatus; count: number }>;
  pendingLeaves: number;
}

export const PAYROLL_COLUMN_LABELS: Record<string, string> = {
  employeeCode: "Employee Code",
  fullName: "Employee Name",
  workEmail: "Work Email",
  phone: "Phone",
  department: "Department",
  designation: "Designation",
  manager: "Reporting Manager",
  location: "Location",
  employmentType: "Employment Type",
  status: "Status",
  joinDate: "Join Date",
  exitDate: "Exit Date",
  baseSalary: "Base Salary",
  currency: "Currency",
  leaveEntitled: "Leave Entitled",
  leaveUsed: "Leave Used",
  leaveAvailable: "Leave Available",
  daysPresent: "Days Present",
  daysAbsent: "Days Absent",
  daysOnLeave: "Days On Leave",
  totalHours: "Timesheet Hours",
  overtimeHours: "Overtime Hours",
};
