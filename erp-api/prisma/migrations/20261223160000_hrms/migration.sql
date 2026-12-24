-- CreateEnum
CREATE TYPE "HrEmployeeStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PROBATION', 'CONFIRMED', 'ON_LEAVE', 'SUSPENDED', 'EXITED');

-- CreateEnum
CREATE TYPE "HrEmploymentType" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN', 'CONSULTANT');

-- CreateEnum
CREATE TYPE "HrDocumentCategory" AS ENUM ('ID_PROOF', 'CONTRACT', 'EDUCATION', 'MEDICAL', 'BANK', 'TAX', 'OTHER');

-- CreateEnum
CREATE TYPE "HrDocumentStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "HrContractType" AS ENUM ('PERMANENT', 'FIXED_TERM', 'PROBATION', 'INTERNSHIP', 'CONSULTANCY');

-- CreateEnum
CREATE TYPE "HrContractStatus" AS ENUM ('DRAFT', 'ACTIVE', 'EXPIRED', 'TERMINATED', 'RENEWED');

-- CreateEnum
CREATE TYPE "HrChecklistKind" AS ENUM ('ONBOARDING', 'OFFBOARDING');

-- CreateEnum
CREATE TYPE "HrLeaveRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "HrApprovalDecision" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "HrAttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'HALF_DAY', 'REMOTE', 'ON_LEAVE');

-- CreateEnum
CREATE TYPE "HrAttendanceSource" AS ENUM ('MANUAL', 'BIOMETRIC', 'API');

-- CreateEnum
CREATE TYPE "HrRegularizationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "HrTimesheetStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "HrExportFormat" AS ENUM ('CSV', 'XLSX');

-- CreateEnum
CREATE TYPE "HrExportStatus" AS ENUM ('COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "HrDepartment" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "headEmployeeId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrDepartment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrDesignation" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "level" TEXT,
    "departmentId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrDesignation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrEmployee" (
    "id" TEXT NOT NULL,
    "employeeCode" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "workEmail" TEXT NOT NULL,
    "personalEmail" TEXT,
    "phone" TEXT,
    "altPhone" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "gender" TEXT,
    "maritalStatus" TEXT,
    "bloodGroup" TEXT,
    "addressLine1" TEXT,
    "addressLine2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postalCode" TEXT,
    "country" TEXT,
    "emergencyContactName" TEXT,
    "emergencyRelation" TEXT,
    "emergencyContactPhone" TEXT,
    "bankName" TEXT,
    "bankAccountNumber" TEXT,
    "bankIfsc" TEXT,
    "taxId" TEXT,
    "nationalId" TEXT,
    "photoUrl" TEXT,
    "userId" TEXT,
    "departmentId" TEXT,
    "designationId" TEXT,
    "managerId" TEXT,
    "location" TEXT NOT NULL DEFAULT 'London',
    "employmentType" "HrEmploymentType" NOT NULL DEFAULT 'FULL_TIME',
    "status" "HrEmployeeStatus" NOT NULL DEFAULT 'DRAFT',
    "joinDate" TIMESTAMP(3) NOT NULL,
    "probationEndDate" TIMESTAMP(3),
    "confirmationDate" TIMESTAMP(3),
    "exitDate" TIMESTAMP(3),
    "exitReason" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrEmployee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrEmployeeDocument" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "HrDocumentCategory" NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" TIMESTAMP(3),
    "status" "HrDocumentStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "uploadedById" TEXT,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrEmployeeDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrEmployeeContract" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "HrContractType" NOT NULL,
    "status" "HrContractStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "salary" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "probationEndDate" TIMESTAMP(3),
    "attachmentUrl" TEXT,
    "notes" TEXT,
    "renewalOfId" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrEmployeeContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrChecklistItem" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" "HrChecklistKind" NOT NULL,
    "title" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "dueDate" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrLeaveType" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "annualQuota" DOUBLE PRECISION NOT NULL,
    "carryForwardMax" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "maxConsecutiveDays" INTEGER,
    "requiresDocument" BOOLEAN NOT NULL DEFAULT false,
    "isPaid" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrLeaveType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrHoliday" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "location" TEXT NOT NULL DEFAULT 'ALL',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrHoliday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrLeaveBalance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "entitled" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "carriedForward" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "used" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "adjusted" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrLeaveBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrLeaveRequest" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "days" DOUBLE PRECISION NOT NULL,
    "reason" TEXT,
    "status" "HrLeaveRequestStatus" NOT NULL DEFAULT 'PENDING',
    "currentLevel" INTEGER NOT NULL DEFAULT 1,
    "totalLevels" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrLeaveRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrLeaveApproval" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "approverId" TEXT,
    "decision" "HrApprovalDecision" NOT NULL DEFAULT 'PENDING',
    "comment" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrLeaveApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrShift" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "graceMinutes" INTEGER NOT NULL DEFAULT 10,
    "weeklyOffDays" INTEGER[] DEFAULT ARRAY[0, 6]::INTEGER[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrRosterEntry" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrRosterEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrAttendance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "status" "HrAttendanceStatus" NOT NULL,
    "checkIn" TEXT,
    "checkOut" TEXT,
    "lateMinutes" INTEGER NOT NULL DEFAULT 0,
    "source" "HrAttendanceSource" NOT NULL DEFAULT 'MANUAL',
    "note" TEXT,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrRegularizationRequest" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "requestedStatus" "HrAttendanceStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "HrRegularizationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewNote" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrRegularizationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrTimesheet" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "status" "HrTimesheetStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrTimesheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrTimesheetEntry" (
    "id" TEXT NOT NULL,
    "timesheetId" TEXT NOT NULL,
    "workDate" TIMESTAMP(3) NOT NULL,
    "project" TEXT,
    "task" TEXT,
    "hours" DOUBLE PRECISION NOT NULL,
    "overtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrTimesheetEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrExportTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "format" "HrExportFormat" NOT NULL DEFAULT 'CSV',
    "columns" TEXT[],
    "filters" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrExportTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrPayrollExport" (
    "id" TEXT NOT NULL,
    "templateId" TEXT,
    "createdById" TEXT NOT NULL,
    "format" "HrExportFormat" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "columns" TEXT[],
    "fileName" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "status" "HrExportStatus" NOT NULL DEFAULT 'COMPLETED',
    "filters" JSONB,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrPayrollExport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HrDepartment_name_key" ON "HrDepartment"("name");

-- CreateIndex
CREATE UNIQUE INDEX "HrDepartment_code_key" ON "HrDepartment"("code");

-- CreateIndex
CREATE INDEX "HrDesignation_departmentId_idx" ON "HrDesignation"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "HrDesignation_title_departmentId_key" ON "HrDesignation"("title", "departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_employeeCode_key" ON "HrEmployee"("employeeCode");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_workEmail_key" ON "HrEmployee"("workEmail");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_userId_key" ON "HrEmployee"("userId");

-- CreateIndex
CREATE INDEX "HrEmployee_status_idx" ON "HrEmployee"("status");

-- CreateIndex
CREATE INDEX "HrEmployee_departmentId_idx" ON "HrEmployee"("departmentId");

-- CreateIndex
CREATE INDEX "HrEmployee_designationId_idx" ON "HrEmployee"("designationId");

-- CreateIndex
CREATE INDEX "HrEmployee_managerId_idx" ON "HrEmployee"("managerId");

-- CreateIndex
CREATE INDEX "HrEmployee_lastName_firstName_idx" ON "HrEmployee"("lastName", "firstName");

-- CreateIndex
CREATE INDEX "HrEmployeeDocument_employeeId_category_idx" ON "HrEmployeeDocument"("employeeId", "category");

-- CreateIndex
CREATE INDEX "HrEmployeeDocument_status_idx" ON "HrEmployeeDocument"("status");

-- CreateIndex
CREATE INDEX "HrEmployeeDocument_expiresAt_idx" ON "HrEmployeeDocument"("expiresAt");

-- CreateIndex
CREATE INDEX "HrEmployeeContract_employeeId_status_idx" ON "HrEmployeeContract"("employeeId", "status");

-- CreateIndex
CREATE INDEX "HrEmployeeContract_endDate_idx" ON "HrEmployeeContract"("endDate");

-- CreateIndex
CREATE INDEX "HrChecklistItem_employeeId_kind_idx" ON "HrChecklistItem"("employeeId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "HrLeaveType_code_key" ON "HrLeaveType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "HrLeaveType_name_key" ON "HrLeaveType"("name");

-- CreateIndex
CREATE INDEX "HrHoliday_date_idx" ON "HrHoliday"("date");

-- CreateIndex
CREATE UNIQUE INDEX "HrHoliday_date_location_key" ON "HrHoliday"("date", "location");

-- CreateIndex
CREATE INDEX "HrLeaveBalance_employeeId_year_idx" ON "HrLeaveBalance"("employeeId", "year");

-- CreateIndex
CREATE UNIQUE INDEX "HrLeaveBalance_employeeId_leaveTypeId_year_key" ON "HrLeaveBalance"("employeeId", "leaveTypeId", "year");

-- CreateIndex
CREATE INDEX "HrLeaveRequest_employeeId_status_idx" ON "HrLeaveRequest"("employeeId", "status");

-- CreateIndex
CREATE INDEX "HrLeaveRequest_status_createdAt_idx" ON "HrLeaveRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "HrLeaveApproval_approverId_decision_idx" ON "HrLeaveApproval"("approverId", "decision");

-- CreateIndex
CREATE UNIQUE INDEX "HrLeaveApproval_requestId_level_key" ON "HrLeaveApproval"("requestId", "level");

-- CreateIndex
CREATE UNIQUE INDEX "HrShift_name_key" ON "HrShift"("name");

-- CreateIndex
CREATE INDEX "HrRosterEntry_date_idx" ON "HrRosterEntry"("date");

-- CreateIndex
CREATE UNIQUE INDEX "HrRosterEntry_employeeId_date_key" ON "HrRosterEntry"("employeeId", "date");

-- CreateIndex
CREATE INDEX "HrAttendance_date_status_idx" ON "HrAttendance"("date", "status");

-- CreateIndex
CREATE UNIQUE INDEX "HrAttendance_employeeId_date_key" ON "HrAttendance"("employeeId", "date");

-- CreateIndex
CREATE INDEX "HrRegularizationRequest_employeeId_status_idx" ON "HrRegularizationRequest"("employeeId", "status");

-- CreateIndex
CREATE INDEX "HrRegularizationRequest_status_createdAt_idx" ON "HrRegularizationRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "HrTimesheet_status_weekStart_idx" ON "HrTimesheet"("status", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "HrTimesheet_employeeId_weekStart_key" ON "HrTimesheet"("employeeId", "weekStart");

-- CreateIndex
CREATE INDEX "HrTimesheetEntry_timesheetId_workDate_idx" ON "HrTimesheetEntry"("timesheetId", "workDate");

-- CreateIndex
CREATE UNIQUE INDEX "HrExportTemplate_name_key" ON "HrExportTemplate"("name");

-- CreateIndex
CREATE INDEX "HrPayrollExport_createdAt_idx" ON "HrPayrollExport"("createdAt");

-- AddForeignKey
ALTER TABLE "HrDesignation" ADD CONSTRAINT "HrDesignation_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HrDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HrDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "HrDesignation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "HrEmployee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployeeDocument" ADD CONSTRAINT "HrEmployeeDocument_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployeeContract" ADD CONSTRAINT "HrEmployeeContract_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrChecklistItem" ADD CONSTRAINT "HrChecklistItem_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLeaveBalance" ADD CONSTRAINT "HrLeaveBalance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLeaveBalance" ADD CONSTRAINT "HrLeaveBalance_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "HrLeaveType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLeaveRequest" ADD CONSTRAINT "HrLeaveRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLeaveRequest" ADD CONSTRAINT "HrLeaveRequest_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "HrLeaveType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLeaveApproval" ADD CONSTRAINT "HrLeaveApproval_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "HrLeaveRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrRosterEntry" ADD CONSTRAINT "HrRosterEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrRosterEntry" ADD CONSTRAINT "HrRosterEntry_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "HrShift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrAttendance" ADD CONSTRAINT "HrAttendance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrRegularizationRequest" ADD CONSTRAINT "HrRegularizationRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrTimesheet" ADD CONSTRAINT "HrTimesheet_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrTimesheetEntry" ADD CONSTRAINT "HrTimesheetEntry_timesheetId_fkey" FOREIGN KEY ("timesheetId") REFERENCES "HrTimesheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrPayrollExport" ADD CONSTRAINT "HrPayrollExport_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "HrExportTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

