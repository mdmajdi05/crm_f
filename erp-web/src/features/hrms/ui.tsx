import type { BadgeTone } from "@/components/ui/badge";
import type {
  HrAttendanceSource,
  HrAttendanceStatus,
  HrContractStatus,
  HrDocumentStatus,
  HrEmployeeStatus,
  HrEmploymentType,
  HrLeaveRequestStatus,
  HrRegularizationStatus,
  HrTimesheetStatus,
} from "@/types/hrms";

const ERROR_MESSAGES: Record<string, string> = {
  FORBIDDEN: "You do not have permission to perform this action.",
  NOT_FOUND: "The record was not found or is outside your scope.",
  VALIDATION_ERROR: "Please check the form fields and try again.",
  INVALID_TRANSITION: "That status change is not allowed from the current state.",
  CONFLICT: "A record with these values already exists.",
  LEAVE_OVERLAP: "This leave request overlaps an existing pending or approved request.",
  INSUFFICIENT_BALANCE: "There is not enough leave balance for this request.",
  ATTENDANCE_EXISTS: "Attendance already exists for this employee and date.",
  EMPLOYEE_NOT_ELIGIBLE: "This employee's current status does not allow that action.",
  REGULARIZATION_EXISTS: "A pending regularization already exists for this date.",
  TIMESHEET_LOCKED: "This timesheet is already submitted or approved.",
  INVALID_APPROVAL_STATE: "The approval workflow is not in a valid state.",
  NETWORK_ERROR: "Network error — check your connection and try again.",
  INTERNAL_ERROR: "Something went wrong on the server. Please try again.",
};

const CODE_LIKE = /^[A-Z][A-Z0-9_.]*$/;

function detailMessages(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  const messages = new Set<string>();
  for (const item of details) {
    if (item && typeof item === "object" && "message" in item) {
      const message = (item as { message?: unknown }).message;
      if (typeof message === "string" && message.trim()) messages.add(message.trim());
    }
  }
  return [...messages];
}

export function errorText(error: unknown): string {
  if (error && typeof error === "object") {
    const value = error as {
      code?: unknown;
      message?: unknown;
      details?: unknown;
      data?: { code?: unknown; message?: unknown; details?: unknown };
    };
    const rawCode = value.code ?? value.data?.code;
    const rawMessage = value.data?.message ?? value.message;
    const code = typeof rawCode === "string" ? rawCode : undefined;
    const message = typeof rawMessage === "string" ? rawMessage.trim() : "";
    const details = detailMessages(value.data?.details ?? value.details);

    if (details.length > 0) return details.join(". ");
    if (message && !CODE_LIKE.test(message)) return message;
    const key = message || code;
    if (key && ERROR_MESSAGES[key]) return ERROR_MESSAGES[key];
  }
  return "Please check the details and try again.";
}

export const EMPLOYEE_STATUSES: HrEmployeeStatus[] = [
  "DRAFT",
  "ACTIVE",
  "PROBATION",
  "CONFIRMED",
  "ON_LEAVE",
  "SUSPENDED",
  "EXITED",
];

export const EMPLOYEE_STATUS_LABEL: Record<HrEmployeeStatus, string> = {
  DRAFT: "Draft",
  ACTIVE: "Active",
  PROBATION: "Probation",
  CONFIRMED: "Confirmed",
  ON_LEAVE: "On leave",
  SUSPENDED: "Suspended",
  EXITED: "Exited",
};

export const EMPLOYEE_STATUS_TONE: Record<HrEmployeeStatus, BadgeTone> = {
  DRAFT: "neutral",
  ACTIVE: "brand",
  PROBATION: "warning",
  CONFIRMED: "success",
  ON_LEAVE: "info",
  SUSPENDED: "danger",
  EXITED: "default",
};

export const EMPLOYMENT_TYPES: HrEmploymentType[] = [
  "FULL_TIME",
  "PART_TIME",
  "CONTRACT",
  "INTERN",
  "CONSULTANT",
];

export const EMPLOYMENT_TYPE_LABEL: Record<HrEmploymentType, string> = {
  FULL_TIME: "Full time",
  PART_TIME: "Part time",
  CONTRACT: "Contract",
  INTERN: "Intern",
  CONSULTANT: "Consultant",
};

export const ATTENDANCE_STATUSES: HrAttendanceStatus[] = [
  "PRESENT",
  "ABSENT",
  "LATE",
  "HALF_DAY",
  "REMOTE",
  "ON_LEAVE",
];

export const ATTENDANCE_STATUS_LABEL: Record<HrAttendanceStatus, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  LATE: "Late",
  HALF_DAY: "Half day",
  REMOTE: "Remote",
  ON_LEAVE: "On leave",
};

export const ATTENDANCE_STATUS_TONE: Record<HrAttendanceStatus, BadgeTone> = {
  PRESENT: "success",
  ABSENT: "danger",
  LATE: "warning",
  HALF_DAY: "info",
  REMOTE: "brand",
  ON_LEAVE: "info",
};

export const ATTENDANCE_SOURCES: HrAttendanceSource[] = ["MANUAL", "BIOMETRIC", "API"];

export const ATTENDANCE_SOURCE_LABEL: Record<HrAttendanceSource, string> = {
  MANUAL: "Manual",
  BIOMETRIC: "Biometric",
  API: "API",
};

export const LEAVE_STATUS_TONE: Record<HrLeaveRequestStatus, BadgeTone> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  CANCELLED: "neutral",
};

export const DOCUMENT_STATUS_TONE: Record<HrDocumentStatus, BadgeTone> = {
  PENDING: "warning",
  VERIFIED: "success",
  REJECTED: "danger",
  EXPIRED: "neutral",
};

export const DOCUMENT_CATEGORIES = [
  "ID_PROOF",
  "CONTRACT",
  "EDUCATION",
  "MEDICAL",
  "BANK",
  "TAX",
  "OTHER",
] as const;

export const CONTRACT_TYPES = [
  "PERMANENT",
  "FIXED_TERM",
  "PROBATION",
  "INTERNSHIP",
  "CONSULTANCY",
] as const;

export const CONTRACT_STATUS_TONE: Record<HrContractStatus, BadgeTone> = {
  DRAFT: "neutral",
  ACTIVE: "success",
  EXPIRED: "warning",
  TERMINATED: "danger",
  RENEWED: "info",
};

export const TIMESHEET_STATUS_TONE: Record<HrTimesheetStatus, BadgeTone> = {
  DRAFT: "neutral",
  SUBMITTED: "warning",
  APPROVED: "success",
  REJECTED: "danger",
};

export const REGULARIZATION_STATUS_TONE: Record<HrRegularizationStatus, BadgeTone> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
};

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function titleLabel(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayIso(): string {
  const now = new Date();
  return isoDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function addDaysIso(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return isoDate(date);
}

export function currentMondayIso(): string {
  const today = new Date(`${todayIso()}T00:00:00.000Z`);
  const day = today.getUTCDay();
  today.setUTCDate(today.getUTCDate() + (day === 0 ? -6 : 1 - day));
  return isoDate(today);
}

export function currentYear(): number {
  return new Date().getFullYear();
}
