import { body, param, query } from "express-validator";

export const EMPLOYEE_STATUSES = [
  "DRAFT",
  "ACTIVE",
  "PROBATION",
  "CONFIRMED",
  "ON_LEAVE",
  "SUSPENDED",
  "EXITED",
];
export const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN", "CONSULTANT"];
export const EMPLOYEE_GENDERS = ["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"];
export const DOCUMENT_CATEGORIES = [
  "ID_PROOF",
  "CONTRACT",
  "EDUCATION",
  "MEDICAL",
  "BANK",
  "TAX",
  "OTHER",
];
export const DOCUMENT_STATUSES = ["PENDING", "VERIFIED", "REJECTED", "EXPIRED"];
export const CONTRACT_TYPES = ["PERMANENT", "FIXED_TERM", "PROBATION", "INTERNSHIP", "CONSULTANCY"];
export const CONTRACT_STATUSES = ["DRAFT", "ACTIVE", "EXPIRED", "TERMINATED", "RENEWED"];
export const CHECKLIST_KINDS = ["ONBOARDING", "OFFBOARDING"];
export const REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"];
export const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT", "LATE", "HALF_DAY", "REMOTE", "ON_LEAVE"];
export const ATTENDANCE_SOURCES = ["MANUAL", "BIOMETRIC", "API"];
export const REGULARIZATION_STATUSES = ["PENDING", "APPROVED", "REJECTED"];
export const TIMESHEET_STATUSES = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"];
export const EXPORT_FORMATS = ["CSV", "XLSX"];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const idRule = (field: string) => param(field).isString().trim().isLength({ min: 1, max: 64 });

const optionalBodyId = (path: string) =>
  body(path).optional({ values: "null" }).isString().trim().isLength({ min: 1, max: 64 });

const optionalText = (path: string, max: number) =>
  body(path).optional({ values: "null" }).isString().trim().isLength({ max });

const dateRule = (path: string, optional = false) => {
  const chain = body(path);
  return (optional ? chain.optional({ values: "null" }) : chain)
    .isString()
    .trim()
    .matches(DATE_RE)
    .withMessage("Use the YYYY-MM-DD format");
};

const optionalQueryDate = (name: string) =>
  query(name).optional().matches(DATE_RE).withMessage("Use the YYYY-MM-DD format");

const optionalQueryId = (name: string) =>
  query(name).optional().isString().trim().isLength({ min: 1, max: 64 });

const paginationRules = [
  query("page").optional().isInt({ min: 1 }).toInt(),
  query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  query("q").optional().isString().trim().isLength({ max: 200 }),
];

const dateRangeQueryRules = [
  optionalQueryDate("from"),
  optionalQueryDate("to"),
  optionalQueryDate("date"),
  query("year").optional().isInt({ min: 2000, max: 2100 }).toInt(),
];

/* --------------------------------- Dashboard -------------------------------- */

export const employeeListRules = [
  query("status").optional().isIn(EMPLOYEE_STATUSES).withMessage("Unknown employee status"),
  query("departmentId").optional().isString().trim().isLength({ max: 64 }),
  query("designationId").optional().isString().trim().isLength({ max: 64 }),
  query("managerId").optional().isString().trim().isLength({ max: 64 }),
  query("employmentType").optional().isIn(EMPLOYMENT_TYPES).withMessage("Unknown employment type"),
  query("sort")
    .optional()
    .isIn(["name", "employeeCode", "joinDate", "status", "createdAt"])
    .withMessage("Unsupported sort field"),
  query("order").optional().isIn(["asc", "desc"]),
  ...paginationRules,
];

export const createEmployeeRules = [
  body("employeeCode")
    .isString()
    .trim()
    .isLength({ min: 2, max: 32 })
    .matches(/^[A-Za-z0-9._-]+$/)
    .withMessage("Employee code may contain letters, digits, dot, dash or underscore"),
  body("firstName").isString().trim().isLength({ min: 1, max: 80 }),
  body("lastName").isString().trim().isLength({ min: 1, max: 80 }),
  body("workEmail").isString().trim().isEmail().isLength({ max: 160 }),
  body("personalEmail")
    .optional({ values: "null" })
    .isString()
    .trim()
    .isEmail()
    .isLength({ max: 160 }),
  optionalText("phone", 32),
  optionalText("altPhone", 32),
  dateRule("dateOfBirth", true),
  body("gender").optional({ values: "null" }).isIn(EMPLOYEE_GENDERS),
  optionalText("maritalStatus", 32),
  optionalText("bloodGroup", 8),
  optionalText("addressLine1", 160),
  optionalText("addressLine2", 160),
  optionalText("city", 80),
  optionalText("state", 80),
  optionalText("postalCode", 24),
  optionalText("country", 80),
  optionalText("emergencyContactName", 120),
  optionalText("emergencyRelation", 60),
  optionalText("emergencyContactPhone", 32),
  optionalText("bankName", 120),
  optionalText("bankAccountNumber", 40),
  optionalText("bankIfsc", 24),
  optionalText("taxId", 40),
  optionalText("nationalId", 40),
  optionalText("photoUrl", 500),
  optionalBodyId("userId"),
  optionalBodyId("departmentId"),
  optionalBodyId("designationId"),
  optionalBodyId("managerId"),
  body("location").optional().isString().trim().isLength({ min: 1, max: 120 }),
  body("employmentType").optional().isIn(EMPLOYMENT_TYPES),
  body("status").optional().isIn(["DRAFT", "ACTIVE", "PROBATION", "CONFIRMED"]),
  dateRule("joinDate"),
  dateRule("probationEndDate", true),
  dateRule("confirmationDate", true),
  optionalText("notes", 2000),
];

export const updateEmployeeRules = [
  idRule("id"),
  body("employeeCode")
    .optional()
    .isString()
    .trim()
    .isLength({ min: 2, max: 32 })
    .matches(/^[A-Za-z0-9._-]+$/),
  body("firstName").optional().isString().trim().isLength({ min: 1, max: 80 }),
  body("lastName").optional().isString().trim().isLength({ min: 1, max: 80 }),
  body("workEmail").optional().isString().trim().isEmail().isLength({ max: 160 }),
  body("personalEmail")
    .optional({ values: "null" })
    .isString()
    .trim()
    .isEmail()
    .isLength({ max: 160 }),
  optionalText("phone", 32),
  optionalText("altPhone", 32),
  dateRule("dateOfBirth", true),
  body("gender").optional({ values: "null" }).isIn(EMPLOYEE_GENDERS),
  optionalText("maritalStatus", 32),
  optionalText("bloodGroup", 8),
  optionalText("addressLine1", 160),
  optionalText("addressLine2", 160),
  optionalText("city", 80),
  optionalText("state", 80),
  optionalText("postalCode", 24),
  optionalText("country", 80),
  optionalText("emergencyContactName", 120),
  optionalText("emergencyRelation", 60),
  optionalText("emergencyContactPhone", 32),
  optionalText("bankName", 120),
  optionalText("bankAccountNumber", 40),
  optionalText("bankIfsc", 24),
  optionalText("taxId", 40),
  optionalText("nationalId", 40),
  optionalText("photoUrl", 500),
  optionalBodyId("userId"),
  optionalBodyId("departmentId"),
  optionalBodyId("designationId"),
  optionalBodyId("managerId"),
  body("location").optional().isString().trim().isLength({ min: 1, max: 120 }),
  body("employmentType").optional().isIn(EMPLOYMENT_TYPES),
  dateRule("joinDate", true),
  dateRule("probationEndDate", true),
  dateRule("confirmationDate", true),
  optionalText("notes", 2000),
];

export const employeeStatusRules = [
  idRule("id"),
  body("status").isIn(EMPLOYEE_STATUSES).withMessage("Unknown employee status"),
  dateRule("exitDate", true),
  optionalText("exitReason", 500),
];

export const employeeIdRules = [idRule("id")];

/* ------------------------------ Org structure ------------------------------- */

export const orgListRules = [query("includeInactive").optional().isBoolean().toBoolean()];

export const createDepartmentRules = [
  body("name").isString().trim().isLength({ min: 2, max: 100 }),
  body("code")
    .isString()
    .trim()
    .isLength({ min: 2, max: 16 })
    .matches(/^[A-Za-z0-9_-]+$/),
  optionalText("description", 500),
  optionalText("headEmployeeId", 64),
];

export const updateDepartmentRules = [
  idRule("id"),
  body("name").optional().isString().trim().isLength({ min: 2, max: 100 }),
  body("code")
    .optional()
    .isString()
    .trim()
    .isLength({ min: 2, max: 16 })
    .matches(/^[A-Za-z0-9_-]+$/),
  optionalText("description", 500),
  optionalText("headEmployeeId", 64),
  body("isActive").optional().isBoolean().toBoolean(),
];

export const createDesignationRules = [
  body("title").isString().trim().isLength({ min: 2, max: 100 }),
  optionalText("level", 40),
  optionalBodyId("departmentId"),
];

export const updateDesignationRules = [
  idRule("id"),
  body("title").optional().isString().trim().isLength({ min: 2, max: 100 }),
  optionalText("level", 40),
  optionalBodyId("departmentId"),
  body("isActive").optional().isBoolean().toBoolean(),
];

/* --------------------------- Documents & contracts -------------------------- */

export const createDocumentRules = [
  idRule("id"),
  body("name").isString().trim().isLength({ min: 2, max: 120 }),
  body("category").isIn(DOCUMENT_CATEGORIES),
  body("fileName").isString().trim().isLength({ min: 1, max: 200 }),
  body("fileUrl").isString().trim().isURL({ require_tld: false }).isLength({ max: 1000 }),
  dateRule("expiresAt", true),
  optionalText("note", 500),
];

export const updateDocumentRules = [
  idRule("id"),
  idRule("docId"),
  body("status").optional().isIn(DOCUMENT_STATUSES),
  optionalText("note", 500),
  dateRule("expiresAt", true),
];

export const documentParamsRules = [idRule("id"), idRule("docId")];

export const createContractRules = [
  idRule("id"),
  body("title").isString().trim().isLength({ min: 2, max: 120 }),
  body("type").isIn(CONTRACT_TYPES),
  dateRule("startDate"),
  dateRule("endDate", true),
  body("salary").isFloat({ min: 0, max: 1_000_000_000 }),
  body("currency").optional().isString().trim().isLength({ min: 3, max: 3 }),
  dateRule("probationEndDate", true),
  optionalText("attachmentUrl", 1000),
  optionalText("notes", 1000),
];

export const updateContractRules = [
  idRule("id"),
  idRule("contractId"),
  body("title").optional().isString().trim().isLength({ min: 2, max: 120 }),
  body("type").optional().isIn(CONTRACT_TYPES),
  body("status").optional().isIn(CONTRACT_STATUSES),
  dateRule("startDate", true),
  dateRule("endDate", true),
  body("salary").optional().isFloat({ min: 0, max: 1_000_000_000 }),
  body("currency").optional().isString().trim().isLength({ min: 3, max: 3 }),
  dateRule("probationEndDate", true),
  optionalText("attachmentUrl", 1000),
  optionalText("notes", 1000),
];

export const contractParamsRules = [idRule("id"), idRule("contractId")];

export const createChecklistItemRules = [
  idRule("id"),
  body("kind").isIn(CHECKLIST_KINDS),
  body("title").isString().trim().isLength({ min: 2, max: 160 }),
  dateRule("dueDate", true),
  body("sortOrder").optional().isInt({ min: 0, max: 999 }).toInt(),
];

export const updateChecklistItemRules = [
  idRule("id"),
  idRule("itemId"),
  body("done").optional().isBoolean().toBoolean(),
  body("title").optional().isString().trim().isLength({ min: 2, max: 160 }),
  dateRule("dueDate", true),
];

export const checklistParamsRules = [idRule("id"), idRule("itemId")];

/* ----------------------------------- Leave ---------------------------------- */

export const leaveTypeRules = [
  body("code")
    .isString()
    .trim()
    .isLength({ min: 2, max: 24 })
    .matches(/^[A-Z0-9_]+$/)
    .withMessage("Use uppercase letters, digits or underscore"),
  body("name").isString().trim().isLength({ min: 2, max: 80 }),
  body("annualQuota").isFloat({ min: 0, max: 366 }),
  body("carryForwardMax").optional().isFloat({ min: 0, max: 366 }),
  body("maxConsecutiveDays").optional({ values: "null" }).isInt({ min: 1, max: 366 }).toInt(),
  body("requiresDocument").optional().isBoolean().toBoolean(),
  body("isPaid").optional().isBoolean().toBoolean(),
];

export const updateLeaveTypeRules = [
  idRule("id"),
  body("name").optional().isString().trim().isLength({ min: 2, max: 80 }),
  body("annualQuota").optional().isFloat({ min: 0, max: 366 }),
  body("carryForwardMax").optional().isFloat({ min: 0, max: 366 }),
  body("maxConsecutiveDays").optional({ values: "null" }).isInt({ min: 1, max: 366 }).toInt(),
  body("requiresDocument").optional().isBoolean().toBoolean(),
  body("isPaid").optional().isBoolean().toBoolean(),
  body("isActive").optional().isBoolean().toBoolean(),
];

export const leaveBalanceRules = [
  optionalQueryId("employeeId"),
  optionalQueryId("leaveTypeId"),
  query("year").optional().isInt({ min: 2000, max: 2100 }).toInt(),
  ...paginationRules,
];

export const adjustBalanceRules = [
  body("employeeId").isString().trim().isLength({ min: 1, max: 64 }),
  body("leaveTypeId").isString().trim().isLength({ min: 1, max: 64 }),
  body("year").isInt({ min: 2000, max: 2100 }).toInt(),
  body("entitled").optional().isFloat({ min: 0, max: 366 }),
  body("carriedForward").optional().isFloat({ min: 0, max: 366 }),
  body("adjusted").optional().isFloat({ min: -366, max: 366 }),
  body("used").optional().isFloat({ min: 0, max: 366 }),
];

export const leaveRequestListRules = [
  query("status").optional().isIn(REQUEST_STATUSES),
  optionalQueryId("employeeId"),
  optionalQueryId("leaveTypeId"),
  ...dateRangeQueryRules,
  ...paginationRules,
];

export const createLeaveRequestRules = [
  optionalBodyId("employeeId"),
  body("leaveTypeId").isString().trim().isLength({ min: 1, max: 64 }),
  dateRule("startDate"),
  dateRule("endDate"),
  body("days").optional().isFloat({ min: 0.5, max: 366 }),
  optionalText("reason", 1000),
];

export const leaveRequestIdRules = [idRule("id")];

export const leaveDecisionRules = [
  idRule("id"),
  body("decision").isIn(["APPROVED", "REJECTED"]),
  optionalText("comment", 500),
];

export const holidayListRules = [
  query("year").optional().isInt({ min: 2000, max: 2100 }).toInt(),
  query("location").optional().isString().trim().isLength({ max: 80 }),
];

export const createHolidayRules = [
  body("name").isString().trim().isLength({ min: 2, max: 120 }),
  dateRule("date"),
  body("location").optional().isString().trim().isLength({ min: 1, max: 80 }),
];

/* ------------------------ Attendance, shifts & rosters ---------------------- */

export const shiftListRules = [query("includeInactive").optional().isBoolean().toBoolean()];

export const createShiftRules = [
  body("name").isString().trim().isLength({ min: 2, max: 80 }),
  body("startTime").matches(TIME_RE).withMessage("Use HH:mm"),
  body("endTime").matches(TIME_RE).withMessage("Use HH:mm"),
  body("graceMinutes").optional().isInt({ min: 0, max: 240 }).toInt(),
  body("weeklyOffDays").optional().isArray({ max: 7 }),
  body("weeklyOffDays.*").isInt({ min: 0, max: 6 }).toInt(),
];

export const updateShiftRules = [
  idRule("id"),
  body("name").optional().isString().trim().isLength({ min: 2, max: 80 }),
  body("startTime").optional().matches(TIME_RE),
  body("endTime").optional().matches(TIME_RE),
  body("graceMinutes").optional().isInt({ min: 0, max: 240 }).toInt(),
  body("weeklyOffDays").optional().isArray({ max: 7 }),
  body("weeklyOffDays.*").isInt({ min: 0, max: 6 }).toInt(),
  body("isActive").optional().isBoolean().toBoolean(),
];

export const rosterListRules = [
  optionalQueryId("employeeId"),
  optionalQueryId("shiftId"),
  ...dateRangeQueryRules,
  query("weekStart").optional().matches(DATE_RE),
  ...paginationRules,
];

export const createRosterRules = [
  body("employeeId").isString().trim().isLength({ min: 1, max: 64 }),
  body("shiftId").isString().trim().isLength({ min: 1, max: 64 }),
  dateRule("date"),
  optionalText("note", 300),
];

export const attendanceListRules = [
  query("status").optional().isIn(ATTENDANCE_STATUSES),
  query("source").optional().isIn(ATTENDANCE_SOURCES),
  optionalQueryId("employeeId"),
  ...dateRangeQueryRules,
  ...paginationRules,
];

export const createAttendanceRules = [
  optionalBodyId("employeeId"),
  dateRule("date"),
  body("status").isIn(ATTENDANCE_STATUSES),
  body("checkIn").optional({ values: "null" }).matches(TIME_RE).withMessage("Use HH:mm"),
  body("checkOut").optional({ values: "null" }).matches(TIME_RE).withMessage("Use HH:mm"),
  body("lateMinutes").optional({ values: "null" }).isInt({ min: 0, max: 1440 }).toInt(),
  body("source").optional().isIn(ATTENDANCE_SOURCES),
  optionalText("note", 500),
];

export const updateAttendanceRules = [
  idRule("id"),
  body("status").optional().isIn(ATTENDANCE_STATUSES),
  body("checkIn").optional({ values: "null" }).matches(TIME_RE),
  body("checkOut").optional({ values: "null" }).matches(TIME_RE),
  body("lateMinutes").optional({ values: "null" }).isInt({ min: 0, max: 1440 }).toInt(),
  body("source").optional().isIn(ATTENDANCE_SOURCES),
  optionalText("note", 500),
];

export const attendanceIdRules = [idRule("id")];

export const regularizationListRules = [
  query("status").optional().isIn(REGULARIZATION_STATUSES),
  optionalQueryId("employeeId"),
  ...dateRangeQueryRules,
  ...paginationRules,
];

export const createRegularizationRules = [
  optionalBodyId("employeeId"),
  dateRule("date"),
  body("requestedStatus").isIn(ATTENDANCE_STATUSES),
  body("reason").isString().trim().isLength({ min: 3, max: 500 }),
];

export const regularizationDecisionRules = [
  idRule("id"),
  body("decision").isIn(["APPROVED", "REJECTED"]),
  optionalText("reviewNote", 500),
];

/* -------------------------------- Timesheets -------------------------------- */

export const timesheetListRules = [
  query("status").optional().isIn(TIMESHEET_STATUSES),
  optionalQueryId("employeeId"),
  ...dateRangeQueryRules,
  query("weekStart").optional().matches(DATE_RE),
  ...paginationRules,
];

const entryRules = [
  body("entries").isArray({ min: 1, max: 31 }),
  body("entries.*.workDate").isString().matches(DATE_RE).withMessage("Use the YYYY-MM-DD format"),
  body("entries.*.project").optional({ values: "null" }).isString().trim().isLength({ max: 120 }),
  body("entries.*.task").optional({ values: "null" }).isString().trim().isLength({ max: 120 }),
  body("entries.*.hours").isFloat({ min: 0.1, max: 24 }),
  body("entries.*.overtimeHours").optional().isFloat({ min: 0, max: 24 }),
  body("entries.*.description")
    .optional({ values: "null" })
    .isString()
    .trim()
    .isLength({ max: 500 }),
];

export const createTimesheetRules = [
  optionalBodyId("employeeId"),
  dateRule("weekStart"),
  ...entryRules,
];

export const updateTimesheetRules = [
  idRule("id"),
  body("action").optional().isIn(["save", "submit", "approve", "reject"]),
  optionalText("reviewNote", 500),
  body("entries").optional().isArray({ min: 1, max: 31 }),
  body("entries.*.workDate").optional().isString().matches(DATE_RE),
  body("entries.*.project").optional({ values: "null" }).isString().trim().isLength({ max: 120 }),
  body("entries.*.task").optional({ values: "null" }).isString().trim().isLength({ max: 120 }),
  body("entries.*.hours").optional().isFloat({ min: 0.1, max: 24 }),
  body("entries.*.overtimeHours").optional().isFloat({ min: 0, max: 24 }),
  body("entries.*.description")
    .optional({ values: "null" })
    .isString()
    .trim()
    .isLength({ max: 500 }),
];

export const timesheetIdRules = [idRule("id")];

/* ----------------------------- Payroll exports ------------------------------ */

export const exportTemplateListRules = [
  query("includeInactive").optional().isBoolean().toBoolean(),
];

const columnRules = [
  body("columns").isArray({ min: 1, max: 40 }),
  body("columns.*").isString().trim().isLength({ min: 1, max: 40 }),
];

export const createExportTemplateRules = [
  body("name").isString().trim().isLength({ min: 2, max: 120 }),
  body("format").optional().isIn(EXPORT_FORMATS),
  ...columnRules,
];

export const updateExportTemplateRules = [
  idRule("id"),
  body("name").optional().isString().trim().isLength({ min: 2, max: 120 }),
  body("format").optional().isIn(EXPORT_FORMATS),
  body("columns").optional().isArray({ min: 1, max: 40 }),
  body("columns.*").isString().trim().isLength({ min: 1, max: 40 }),
  body("filters").optional({ values: "null" }),
  body("isActive").optional().isBoolean().toBoolean(),
];

const exportListRulesPagination = [
  query("format").optional().isIn(EXPORT_FORMATS),
  ...paginationRules,
];

export const exportListRules = [...exportListRulesPagination];

export const createExportRules = [
  body("format").optional().isIn(EXPORT_FORMATS),
  body("templateId").optional({ values: "null" }).isString().trim().isLength({ min: 1, max: 64 }),
  dateRule("periodStart"),
  dateRule("periodEnd"),
  body("columns").optional().isArray({ min: 1, max: 40 }),
  body("columns.*").isString().trim().isLength({ min: 1, max: 40 }),
  body("departmentId").optional({ values: "null" }).isString().trim().isLength({ max: 64 }),
  body("status")
    .optional({ values: "null" })
    .isIn(["ACTIVE", "PROBATION", "CONFIRMED", "ON_LEAVE"]),
];

export const exportIdRules = [idRule("id")];
