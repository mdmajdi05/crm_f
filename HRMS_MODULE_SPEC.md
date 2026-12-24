# HRMS Module Specification for NegBuy ERP

## Overview
This document specifies the HRMS (Human Resource Management System) module built from scratch for NegBuy ERP, following the existing CRM and CMS conventions.

**Product**: NegBuy ERP  
**Module**: HRMS (new, planned status)  
**Tech Stack**: Next.js + Prisma ORM + PostgreSQL  
**Multi-tenant**: Yes (via `Website` model)  
**Roles**: ADMIN, MANAGER, EMPLOYEE (plus isSuperAdmin)  
**Database**: PostgreSQL via Prisma ORM  

---

## Step 1: Clarifying Questions (Assumed Defaults)
- Tech stack assumed: Next.js (app router) + Prisma + PostgreSQL (matching live CRM/CMS)
- Roles assumed: ADMIN, MANAGER, EMPLOYEE (matching `Role` enum in schema + HRMS additions)
- Multi-tenant: Yes (each HRMS record belongs to a `websiteId`)
- DB: PostgreSQL (matching existing convention)

---

## Step 2: Architecture Overview

### Module Structure
```
erp-api/src/modules/hrs/
  ├── validators.ts      - express-validator rules
  ├── serializer.ts      - Prisma serialization functions
  ├── policy.ts          - RBAC policies and role checks
  ├── employees.ts       - Employee CRUD + bulk actions
  ├── contracts.ts       - Contract CRUD
  ├── documents.ts       - Document CRUD + versioning
  ├── leave.ts           - Leave request CRUD + approval flow
  ├── attendance.ts      - Attendance capture + bulk update
  ├── timesheets.ts      - Timesheet CRUD + submit/approve
  └── payroll-exports.ts - Payroll export + line items

erp-web/src/features/hrs/
  ├── schemas.ts         - Zod validation schemas
  ├── index.ts           - TypeScript type exports

erp-api/src/modules/hrs/index.ts  - Module re-exports
erp-api/prisma/schema.prisma  - Prisma schema with HRMS models
```

### How HRMS Fits Beside CRM and CMS
- **CRM**: Leads, emails, tasks, teams → sales-focused
- **CMS**: Websites, products, blogs, categories → content-focused  
- **HRMS**: Employees, contracts, leave, attendance, payroll → people-focused
- **Shared patterns**: 
  - All modules use `requireModule(user, "MODULE_NAME")` for auth
  - All modules use `audit()` for audit logging
  - All modules use express-validator for validation
  - All modules use Prisma serializers with consistent select patterns
  - All modules use RBAC via `hasRole(user, "MODULE_NAME", "ROLE")`
  - Multi-tenancy via `websiteId` field on all HRMS models

### Key Design Decisions
1. **FK-based relationships** in Prisma schema (simpler than bidirectional `@relation`)
2. **Service-layer relationship enforcement** (rather than Prisma-level constraints)
3. **Soft deletes** via status transitions (e.g., `ACTIVE` → `EXITED`)
4. **Configurable export columns** for payroll (JSON `columnConfig`)
5. **Multi-level leave approval** with escalation support

---

## Step 3: Data Model and Field-Level Audit Tables

### Prisma Schema Enhancements
The Prisma schema was extended with HRMS enums and models. See the full schema at `erp-api/prisma/schema.prisma`.

### HRMS Enums Added
| Enum | Values |
|------|--------|
| `EmployeeStatus` | DRAFT, ACTIVE, PROBATION, CONFIRMED, ON_LEAVE, SUSPENDED, EXITED |
| `ContractType` | PERMANENT, CONTRACTOR, INTERN, TEMPORARY |
| `LeaveType` | ANNUAL, SICK, MATERNITY, PATERNITY, COMPASSIONATE, UNPAID, MATERNITY_EXTENSION |
| `AttendanceState` | PRESENT, ABSENT, LATE, HALF_DAY, REMOTE, ON_LEAVE |
| `DocumentCategory` | ID, CONTRACT, TAX, BANK, EMERGENCY, CERTIFICATE, OTHER |
| `DocumentVerificationStatus` | PENDING, VERIFIED, EXPIRED, REJECTED |
| `OvertimeStatus` | PENDING, APPROVED, REJECTED |
| `Gender` | MALE, FEMALE, OTHER |

### Key Models and Fields

#### Employee Model
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `status` | EmployeeStatus | Yes | DRAFT | isIn(EmployeeStatuses) | Lifecycle state |
| `employmentType` | ContractType | Yes | PERMANENT | isIn(ContractTypes) | PERMANENT/CONTRACTOR/etc. |
| `salary` | Decimal? | No | null | min: 0 | @db.Decimal(12,2) |
| `currency` | String | No | "USD" | length: 3 | Currency code |
| `hireDate` | DateTime | No | now() | isISO8601 | Employment start |
| `terminatedAt` | DateTime? | No | null | - | Null if active |
| `orgDepartmentId` | String? | No | null | - | FK to OrgDepartment |
| `orgDesignationId` | String? | No | null | - | FK to OrgDesignation |
| `reportingManagerId` | String? | No | null | - | FK to Employee (self) |
| `emergencyContactName` | String? | No | - | max: 120 | - |
| `emergencyContactPhone` | String? | No | - | regex phone | - |
| `bankAccountNumber` | String? | No | - | max: 50 | - |
| `panNumber` | String? | No | - | max: 20 | Tax ID |
| `aadhaarNumber` | String? | No | - | max: 50 | Unique ID (India) |
| `passportNumber` | String? | No | - | max: 50 | For international |
| `visaStatus` | String? | No | - | max: 50 | VALID/EXPIRED/N/A |
| `workPermitNumber` | String? | No | - | max: 50 | For foreign nationals |
| `photoPublicId` | String? | No | - | - | Cloudinary reference |
| `createdById` | String | Yes | actor.id | - | Audit trail |
| `createdAt` | DateTime | Yes | now() | - | Audit trail |
| `updatedAt` | DateTime | Yes | @updatedAt | - | Audit trail |

#### Contract Model
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `employeeId` | String | Yes | - | - | FK to Employee |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `type` | ContractType | No | PERMANENT | isIn(ContractTypes) | - |
| `title` | String | Yes | - | min: 1, max: 200 | e.g. "Employment Agreement" |
| `startDate` | DateTime | Yes | - | isISO8601 | - |
| `endDate` | DateTime? | No | null | isISO8601 | Null if ongoing |
| `salary` | Decimal | No | null | min: 0 | - |
| `probationPeriod` | Int? | No | null | min: 0 | In days |
| `status` | EmployeeStatus | Yes | ACTIVE | isIn(EmployeeStatuses) | ACTIVE/TERMINATED |
| `attachments` | Attachment[] | No | - | - | Contract documents |

#### Document Model (with versioning)
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `employeeId` | String | Yes | - | - | FK to Employee |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `category` | DocumentCategory | Yes | - | isIn(DocumentCategories) | ID/CONTRACT/TAX/etc. |
| `title` | String | Yes | - | min: 1, max: 200 | e.g. "PAN Card" |
| `fileName` | String | Yes | - | min: 1, max: 200 | - |
| `mimeType` | String? | No | null | - | e.g. "application/pdf" |
| `size` | Int? | No | null | min: 0 | File size in bytes |
| `version` | Int | Yes | 1 | - | Version numbering |
| `effectiveFrom` | DateTime | Yes | now() | - | When version becomes effective |
| `effectiveUntil` | DateTime? | No | null | - | When version expires |
| `expiryDate` | DateTime? | No | null | isISO8601 | Document expiry |
| `verificationStatus` | DocumentVerificationStatus | Yes | PENDING | isIn(DocumentVerificationStatuses) | - |
| `verifiedBy` | String? | No | null | max: 64 | User who verified |
| `verifiedAt` | DateTime? | No | null | - | When verified |
| `verificationNotes` | String? | No | null | max: 500 | Notes from verification |
| `uploadedById` | String | Yes | actor.id | - | Audit trail |
| `uploadedAt` | DateTime | Yes | now() | - | Audit trail |

#### OrgDepartment Model
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `name` | String | Yes | - | - | e.g. "Engineering" |
| `code` | String? | No | - | unique: [websiteId, code] | e.g. "ENG" |
| `parentId` | String? | No | null | self-referencing | Hierarchical departments |
| `lft` / `rgt` | Int | No | - | - | Nested set pattern |
| `level` | Int | Yes | - | - | 1 = top-level |
| `isActive` | Boolean | Yes | true | - | - |
| `sortOrder` | Int | Yes | 0 | - | - |

#### OrgDesignation Model
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `name` | String | Yes | - | - | e.g. "Software Engineer" |
| `code` | String? | No | - | unique: [websiteId, code] | e.g. "SE" |
| `departmentId` | String | Yes | - | - | FK to OrgDepartment |
| `level` | Int | Yes | - | - | 1 = entry, 5 = manager |
| `isActive` | Boolean | Yes | true | - | - |
| `sortOrder` | Int | Yes | 0 | - | - |

#### Leave Model
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `employeeId` | String | Yes | - | - | FK to Employee |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `type` | LeaveType | Yes | - | isIn(LeaveTypes) | ANNUAL/SICK/etc. |
| `startDate` | DateTime | Yes | - | isISO8601 | - |
| `endDate` | DateTime? | No | null | isISO8601 | - |
| `daysRequested` | Decimal | No | null | min: 0 | e.g. 1.5 for half-day |
| `daysTaken` | Decimal | Yes | 0 | @default(0) | - |
| `balanceBefore` | Decimal | Yes | 0 | - | Balance before request |
| `balanceAfter` | Decimal | Yes | 0 | - | Balance after request |
| `status` | String | Yes | "PENDING" | isIn(["PENDING","APPROVED","REJECTED","CANCELLED"]) | - |
| `reason` | String? | No | null | max: 500 | Employee-provided |
| `approvedBy` | String? | No | null | max: 64 | HR/manager who approved |
| `approvedAt` | DateTime? | No | null | - | When approved |
| `cancelledAt` | DateTime? | No | null | - | When cancelled |
| `cancellationReason` | String? | No | null | max: 500 | Reason for cancellation |
| `delegationTo` | String? | No | null | max: 64 | Another employee who covers |

#### Attendance Model
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `employeeId` | String | Yes | - | - | FK to Employee |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `date` | DateTime | Yes | now() | - | The attendance date |
| `state` | AttendanceState | Yes | - | isIn(AttendanceStates) | PRESENT/ABSENT/etc. |
| `checkIn` | DateTime? | No | null | isISO8601 | When checked in |
| `checkOut` | DateTime? | No | null | isISO8601 | When checked out |
| `lateMinutes` | Int | Yes | 0 | min: 0 | Minutes late |
| `earlyMinutes` | Int | Yes | 0 | min: 0 | Minutes left early |
| `workedHours` | Decimal | Yes | 0 | @db.Decimal(10,2) | Actual hours worked |
| `leaveId` | String? | No | null | - | FK to Leave (if on leave) |
| `source` | String | No | "MANUAL" | isIn(["MANUAL","BIOMETRIC","API_IMPORT","ROSTER"]) | Capture source |
| `referenceId` | String? | No | null | - | Biometric device ID or API ref |
| `notes` | String? | No | null | max: 500 | Supervisor notes |

#### Timesheet Model
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `employeeId` | String | Yes | - | - | FK to Employee |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `date` | DateTime | Yes | now() | isISO8601 | The timesheet date |
| `description` | String? | No | null | max: 500 | Freeform |
| `hoursWorked` | Decimal | Yes | - | min: 0 | @db.Decimal(10,2) | Total hours |
| `overtimeHours` | Decimal | Yes | 0 | @db.Decimal(10,2) | Overtime hours |
| `regularHours` | Decimal | Yes | calculated | - | hoursWorked - overtimeHours |
| `status` | String | Yes | "DRAFT" | isIn(["DRAFT","SUBMITTED","APPROVED","REJECTED"]) | - |
| `approvedBy` | String? | No | null | max: 64 | Manager who approved |
| `approvedAt` | DateTime? | No | null | - | When approved |

#### PayrollExport Model
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `exportName` | String | Yes | - | min: 1, max: 200 | e.g. "March 2025 Payroll" |
| `exportType` | String | Yes | - | isIn(["CSV","XLSX","PDF"]) | Output format |
| `periodStart` | DateTime | Yes | - | isISO8601 | Start of pay period |
| `periodEnd` | DateTime | Yes | - | isISO8601 | End of pay period |
| `status` | String | Yes | "PENDING" | isIn(["PENDING","PROCESSING","COMPLETED","FAILED"]) | - |
| `fileUrl` | String? | No | null | - | Where file is stored |
| `columnConfig` | Json? | No | {} | - | Configurable columns |
| `exportedBy` | String | Yes | actor.id | - | Audit trail |
| `exportedAt` | DateTime? | No | null | - | When exported |
| `recordCount` | Int | Yes | 0 | - | Number of employees |
| `totalGross` | Decimal | Yes | 0 | @db.Decimal(14,2) | Total gross pay |
| `totalNet` | Decimal | Yes | 0 | @db.Decimal(14,2) | Total net pay |

#### PayrollLineItem Model
| Field | Type | Required? | Default | Validation | Notes |
|-------|------|-----------|---------|------------|-------|
| `id` | String | Yes | `@id @default(cuid())` | - | Primary key |
| `payrollExportId` | String | Yes | - | - | FK to PayrollExport |
| `employeeId` | String | Yes | - | - | FK to Employee |
| `websiteId` | String | Yes | - | - | Multi-tenant |
| `baseSalary` | Decimal | Yes | - | @db.Decimal(12,2) | - |
| `overtimePay` | Decimal | Yes | 0 | @db.Decimal(12,2) | - |
| `bonuses` | Decimal | Yes | 0 | @db.Decimal(12,2) | - |
| `allowances` | Decimal | Yes | 0 | @db.Decimal(12,2) | - |
| `tax` | Decimal | Yes | 0 | @db.Decimal(12,2) | - |
| `insurance` | Decimal | Yes | 0 | @db.Decimal(12,2) | - |
| `loanRepayment` | Decimal | Yes | 0 | @db.Decimal(12,2) | - |
| `otherDeductions` | Decimal | Yes | 0 | @db.Decimal(12,2) | - |
| `netPay` | Decimal | Yes | - | @db.Decimal(12,2) | - |
| `periodStart` | DateTime | Yes | - | isISO8601 | - |
| `periodEnd` | DateTime | Yes | - | isISO8601 | - |

### Audit Fields (Present on All HRMS Models)
- `createdById` / `createdBy` - Who created the record
- `createdAt` - Timestamp of creation
- `updatedAt` / `updatedBy` - Timestamp of last update
- `meta` (Json?) - Additional metadata for audit actions

---

## Step 4: Workflow Traces

### People Records Workflow

**Input → Validation → State Change → Side Effects → Output**

1. **Create Employee**
   - **Input**: `POST /api/v1/hrs/employees` with employee data
   - **Validation**: `createEmployeeRules` - checks orgDept/orDesignation exist, validates salary >= 0, currency is 3 chars, phone format, etc.
   - **State Change**: Creates Employee with status="DRAFT" (default), sets createdById=actor.id
   - **Side Effects**: 
     - Audit log: `employee.create` with meta `{department, status}`
     - If orgDepartmentId provided, employee appears in department's employee list
   - **Output**: `201` with serialized Employee object

2. **Update Employee**
   - **Input**: `PATCH /api/v1/hrs/employees/:id` with partial data
   - **Validation**: `updateEmployeeRules` - only allows specific fields based on role
   - **Permission Check**: `canEditEmployee()` - HR admins/managers can edit; employees can edit own profile
   - **State Change**: Updates specified fields only (partial update pattern)
   - **Side Effects**: 
     - Audit log: `employee.update` with meta `{fields: Object.keys(input)}`
     - If status changes from DRAFT → ACTIVE, may trigger onboarding checklist
   - **Output**: `200` with serialized Employee object

3. **Terminate Employee**
   - **Input**: `POST /api/v1/hrs/employees/:id/terminate`
   - **Validation**: Requires HR admin role
   - **State Change**: Sets status="EXITED", terminatedAt=now(), terminationReason
   - **Side Effects**: 
     - Audit log: `employee.terminate`
     - Triggers offboarding checklist
     - Related contracts marked as TERMINATED
     - Leave requests status reviewed
   - **Output**: `200` with serialized Employee object

### Leave and Attendance Workflow

**Multi-level Approval Workflow**

1. **Create Leave Request**
   - **Input**: `POST /api/v1/hrs/leave` with leave data
   - **Validation**: `createLeaveRules` - validates employee exists, endDate >= startDate, daysRequested > 0
   - **Balance Check**: Checks employee has sufficient leave balance (policy-dependent)
   - **Overlap Check**: Validates no overlapping approved leaves
   - **State Change**: Creates leave with status="PENDING"
   - **Side Effects**: 
     - Audit log: `leave.create` with meta `{type, employeeId, status: "PENDING"}`
     - Updates employee's balanceBefore/balanceAfter
   - **Output**: `201` with serialized Leave object

2. **Approve/Reject Leave**
   - **Input**: `PATCH /api/v1/hrs/leave/:id` with status="APPROVED" or "REJECTED"
   - **Permission Check**: `canApproveLeave()` - HR admins/managers only
   - **State Change**: Updates status, sets approvedBy=actor.id, approvedAt=now() or cancelledAt/cancellationReason
   - **Side Effects**: 
     - Audit log: `leave.approve` or `leave.reject`
     - Triggers balance calculation (balanceAfter)
     - May trigger delegation coverage assignment
   - **Output**: `200` with serialized Leave object

3. **Leave Cancellation**
   - **Input**: `POST /api/v1/hrs/leave/:id/cancel` with reason
   - **Validation**: Only PENDING leaves can be cancelled
   - **State Change**: Sets status="CANCELLED", cancelledAt=now(), cancellationReason
   - **Side Effects**: Audit log: `leave.cancel`
   - **Output**: `200` with serialized Leave object

### Time and Payroll Export Workflow

**Timesheet Submission → Approval → Payroll Generation**

1. **Create Timesheet**
   - **Input**: `POST /api/v1/hrs/timesheets` with date, hoursWorked
   - **Validation**: `createTimesheetRules` - validates employee exists, hoursWorked >= 0
   - **Duplicate Check**: Validates no existing timesheet for same date
   - **State Change**: Creates timesheet with status="DRAFT"
   - **Side Effects**: Audit log: `timesheet.create`
   - **Output**: `201` with serialized Timesheet

2. **Submit Timesheet**
   - **Input**: `POST /api/v1/hrs/timesheets/:id/submit`
   - **Validation**: Only employee can submit own timesheet; must be in DRAFT status
   - **State Change**: Sets status="SUBMITTED"
   - **Side Effects**: Audit log: `timesheet.submit`
   - **Output**: `200` with serialized Timesheet

3. **Approve Timesheet**
   - **Input**: `POST /api/v1/hrs/timesheets/:id/approve` (HR admin)
   - **Permission Check**: `isHrAdmin()` or `isHrManager()`
   - **State Change**: Sets status="APPROVED", approvedBy=actor.id, approvedAt=now()
   - **Side Effects**: Audit log: `timesheet.approve`
   - **Output**: `200` with serialized Timesheet

4. **Generate Payroll Export**
   - **Input**: `POST /api/v1/hrs/payroll-exports` with period dates, column config
   - **Validation**: `createPayrollExportRules` - validates periodStart <= periodEnd
   - **Data Collection**: Aggregates attendance, leaves, timesheets for the period
   - **Line Item Calculation**: For each employee: baseSalary, overtimePay, taxes, deductions, netPay
   - **State Change**: Sets status="PROCESSING", calculates totalGross/totalNet, generates fileUrl
   - **Side Effects**: 
     - Audit log: `payrollexport.generate`
     - Creates PayrollLineItem records for each employee
     - May trigger email notifications to employees
   - **Output**: `201` with serialized PayrollExport + line item summary

---

## Step 5: API Design

### Endpoint Convention
All HRMS endpoints follow the pattern: `POST/GET/PUT/DELETE /api/v1/hrs/{resource}`

### API Endpoints Summary

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| `GET` | `/api/v1/hrs/employees` | List employees with filters | `requireHr` |
| `POST` | `/api/v1/hrs/employees` | Create employee | `requireHrAdmin` |
| `GET` | `/api/v1/hrs/employees/:id` | Get employee by ID | `requireHr` |
| `PATCH` | `/api/v1/hrs/employees/:id` | Update employee | `requireHr` |
| `POST` | `/api/v1/hrs/employees/:id/terminate` | Terminate employee | `requireHrAdmin` |
| `GET` | `/api/v1/hrs/contracts` | List contracts | `requireHr` |
| `POST` | `/api/v1/hrs/contracts` | Create contract | `requireHrAdmin` |
| `GET` | `/api/v1/hrs/contracts/:id` | Get contract by ID | `requireHr` |
| `PATCH` | `/api/v1/hrs/contracts/:id` | Update contract | `requireHr` |
| `POST` | `/api/v1/hrs/contracts/:id/terminate` | Terminate contract | `requireHrAdmin` |
| `GET` | `/api/v1/hrs/documents` | List documents | `requireHr` |
| `POST` | `/api/v1/hrs/documents` | Create document | `requireHrAdmin` |
| `GET` | `/api/v1/hrs/documents/:id` | Get document by ID | `requireHr` |
| `PATCH` | `/api/v1/hrs/documents/:id` | Update document | `requireHr` |
| `POST` | `/api/v1/hrs/documents/:id/delete` | Delete document | `requireHrAdmin` |
| `GET` | `/api/v1/hrs/leave` | List leave requests | `requireHr` |
| `POST` | `/api/v1/hrs/leave` | Create leave request | `requireHr` |
| `GET` | `/api/v1/hrs/leave/:id` | Get leave by ID | `requireHr` |
| `PATCH` | `/api/v1/hrs/leave/:id` | Update leave (approve/reject/cancel) | `requireHr` |
| `POST` | `/api/v1/hrs/leave/:id/cancel` | Cancel leave request | `requireHr` |
| `GET` | `/api/v1/hrs/attendance` | List attendance records | `requireHr` |
| `POST` | `/api/v1/hrs/attendance` | Create attendance record | `requireHr` |
| `GET` | `/api/v1/hrs/attendance/:id` | Get attendance by ID | `requireHr` |
| `PATCH` | `/api/v1/hrs/attendance/:id` | Update attendance | `requireHr` |
| `POST` | `/api/v1/hrs/attendance/bulk` | Bulk update attendance | `requireHrAdmin` |
| `GET` | `/api/v1/hrs/timesheets` | List timesheets | `requireHr` |
| `POST` | `/api/v1/hrs/timesheets` | Create timesheet | `requireHr` |
| `GET` | `/api/v1/hrs/timesheets/:id` | Get timesheet by ID | `requireHr` |
| `POST` | `/api/v1/hrs/timesheets/:id/submit` | Submit timesheet | `requireHr` |
| `POST` | `/api/v1/hrs/timesheets/:id/approve` | Approve timesheet | `requireHrAdmin` |
| `GET` | `/api/v1/hrs/payroll-exports` | List payroll exports | `requireHr` |
| `POST` | `/api/v1/hrs/payroll-exports` | Create payroll export | `requireHrAdmin` |
| `GET` | `/api/v1/hrs/payroll-exports/:id` | Get payroll export by ID | `requireHr` |
| `POST` | `/api/v1/hrs/payroll-exports/:id/generate` | Generate payroll export | `requireHrAdmin` |

### Request/Response Contracts

**Employee List Response**
```json
{
  "items": [{ /* serialized employee */ }],
  "meta": { "page": 1, "limit": 20, "total": 150 }
}
```

**Employee Create Response**
```json
{
  "id": "emp_abc123",
  "websiteId": "ws_def456",
  "status": "DRAFT",
  "employmentType": "PERMANENT",
  "salary": 50000,
  "currency": "USD",
  "hireDate": "2024-01-15T00:00:00.000Z",
  "orgDepartmentId": "dept_eng",
  "orgDesignationId": "des_SE",
  "createdById": "usr_admin",
  "createdAt": "2024-01-15T10:30:00.000Z",
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

**Leave Create Response**
```json
{
  "id": "leave_xyz789",
  "employeeId": "emp_abc123",
  "websiteId": "ws_def456",
  "type": "ANNUAL",
  "startDate": "2024-03-01T00:00:00.000Z",
  "endDate": "2024-03-07T00:00:00.000Z",
  "daysRequested": 5,
  "daysTaken": 0,
  "balanceBefore": 15,
  "balanceAfter": 10,
  "status": "PENDING",
  "reason": "Vacation trip",
  "createdAt": "2024-01-15T10:30:00.000Z"
}
```

**Payroll Export Generate Response**
```json
{
  "id": "export_abc123",
  "exportName": "March 2025 Payroll",
  "exportType": "XLSX",
  "periodStart": "2025-03-01T00:00:00.000Z",
  "periodEnd": "2025-03-31T23:59:59.999Z",
  "status": "COMPLETED",
  "fileUrl": "/api/v1/hrs/payroll/exports/export_abc123?download=true",
  "columnConfig": {
    "includeEmployeeName": true,
    "includeBaseSalary": true,
    "includeOvertime": false,
    "includeTax": true,
    "includeNetPay": true
  },
  "recordCount": 45,
  "totalGross": 215000,
  "totalNet": 185000,
  "lineItemCount": 45,
  "createdAt": "2025-03-31T12:00:00.000Z"
}
```

### Pagination, Filtering, Sorting
- **Pagination**: `page` (default: 1), `limit` (default: 20, max: 100)
- **Filtering**: Query params for each field (e.g., `?status=ACTIVE&department=ENG`)
- **Search**: `q` parameter for text search in relevant fields
- **Sorting**: `sort` (field name), `order` (asc/desc, default: desc)

### Error Response Format
```json
{
  "error": "VALIDATION_ERROR",
  "message": "Validation failed",
  "details": [
    { "field": "salary", "message": "Salary must be positive" },
    { "field": "email", "message": "Enter a valid email" }
  ]
}
```

---

## Step 6: UI/UX Specification

### People Records Screens

#### Employee List Screen
- **Layout**: 
  - Header: "Employees" + "Create Employee" button
  - Toolbar: Filter by status (select), department (select), designation (search), employment type (select)
  - Table: Paginated with columns: Name, Designation, Department, Status, Hire Date, Actions
  - Empty state: "No employees found. Click 'Create Employee' to add."
- **Features**:
  - Row hover with select checkboxes
  - Bulk action toolbar: "Change status", "Terminate selected"
  - Sortable column headers
  - Keyboard nav: Tab through fields, Enter to select
- **Forms (Create/Edit)**:
  - **Tabs**: Personal Info, Contact, Employment, Bank/Tax, Documents
  - **Inline validation**: Error messages appear below fields
  - **Required markers**: Red asterisk `*`
  - **Helper text**: Grey text below fields for optional guidance
  - **Photo upload**: Drag-and-drop or browse, with preview
  - **Emergency contact**: Collapsible section
  - **Validation on blur**: Fields validate when user tabs away
- **Success toast**: "Employee created successfully"
- **Error toast**: "Failed to save employee. Please try again."
- **Confirmation modal**: "Are you sure you want to terminate this employee?" with "Cancel" and "Terminate" buttons

#### Employee Detail/Edit Form
- **Sections**:
  1. **Personal**: Name, email, photo, date of birth, gender
  2. **Contact**: Phone, emergency contact (name, phone, relationship, address)
  3. **Employment**: Department, designation, reporting manager, employment type, hire date, salary, currency
  4. **Tax/ID**: PAN, Aadhaar/Passport, visa status, work permit
  5. **Bank**: Account name, number, bank name, branch
  6. **Notes**: Freeform text area
- **Conditionally required**: 
  - PAN number required if salary > 0
  - Bank account number required if employmentType = "PERMANENT"
  - Emergency contact required for all employees
- **Loading state**: Skeleton table rows while data loads
- **Error state**: "Failed to load employee. Please try again."
- **Accessibility**: 
  - Labels associated with inputs via `htmlFor`
  - Contrast ratio >= 4.5:1 for normal text
  - Keyboard focus visible
  - ARIA labels on interactive elements
  - Escape key closes modals

#### Create Employee Form Tabs
- **Personal Info**: Name, photo, DOB, gender
- **Contact**: Phone, emergency contact (collapsible)
- **Employment**: Dept, designation, reporting manager, employment type, salary, hire date
- **Tax/ID**: PAN, visa, work permit
- **Bank**: Account details

### Leave and Attendance Screens

#### Leave List Screen
- **Layout**:
  - Header: "Leave Requests" + filters (status select, type select, employee select)
  - Table with columns: Employee, Type, Start Date, End Date, Days, Status, Actions
  - Status badges: PENDING (orange), APPROVED (green), REJECTED (red), CANCELLED (gray)
  - Row actions: "Approve", "Reject", "Cancel" (for PENDING only)
- **Filters**: 
  - Date range picker (from/to)
  - Leave type filter
  - Employee filter
  - Status filter
- **Empty state**: "No leave requests found."
- **Bulk actions**: "Approve all PENDING", "Reject all REJECTED"

#### Leave Create Form
- **Fields**:
  - Employee (select, required)
  - Leave type (select, required: ANNUAL/SICK/MATERNITY/etc.)
  - Start date (date picker, required)
  - End date (date picker, required, must >= start date)
  - Days requested (number input, optional, auto-calculated from dates)
  - Reason (text area, optional)
  - Delegation to (select another employee, optional)
- **Validation**: 
  - End date >= start date
  - Days requested matches date difference (or auto-calculate)
  - Employee must have sufficient balance
- **Success**: "Leave request submitted successfully. Awaiting approval."
- **Error**: "Employee does not have sufficient leave balance."

#### Attendance Capture Screen
- **Layout**:
  - Calendar grid view by date
  - Employee list filter
  - Daily attendance capture per employee
- **Attendance States**: 
  - PRESENT (green check)
  - ABSENT (red X)
  - LATE (clock icon with minutes)
  - HALF_DAY (half green/half red)
  - REMOTE (laptop icon)
  - ON_LEAVE (leave badge)
- **Capture methods**:
  - **Manual**: Select state, add notes
  - **Biometric**: Import from device (reference ID)
  - **API**: Import from external system (reference ID)
  - **Roster**: Auto-generated from shift schedule
- **Weekly off detection**: Automatically marks weekly off days
- **Success**: "Attendance recorded for 20 employees."
- **Error**: "Failed to save attendance. Please try again."

### Time and Payroll Export Screens

#### Timesheet List Screen
- **Layout**: 
  - Header: "Timesheets" + filters (status select, employee select, date range)
  - Table with columns: Employee, Date, Hours Worked, Overtime, Regular Hours, Status, Actions
  - Status badges: DRAFT (yellow), SUBMITTED (blue), APPROVED (green), REJECTED (red)
- **Features**:
  - "Submit timesheet" button (visible for DRAFT timesheets belonging to current user)
  - "Edit" only for DRAFT timesheets
  - Weekly summary total at bottom

#### Payroll Export Screen
- **Layout**:
  - Header: "Payroll Exports" + "Create Export" button
  - Table with columns: Export Name, Type, Period, Status, Record Count, Total Gross, Total Net, Actions
  - Filters: Status select, Type select, Date range
- **Create Export Form**:
  - Export name (text, required)
  - Type (select: CSV/XLSX/PDF, required)
  - Period start/end (date range picker, required)
  - Column configuration (advanced toggle)
    - Checkboxes for: Employee name, Base salary, Overtime, Bonuses, Allowances, Tax, Insurance, Deductions, Net pay
    - Saved filters: "Save as template"
- **Scheduled exports**: "Schedule recurring export" (cron expression)
- **Success toast**: "Payroll export generated successfully. 45 records processed."
- **Error toast**: "Payroll export failed. Please check the error logs."

#### Payroll Export Details
- **Sections**:
  1. **Export Summary**: Name, type, period, status, record count, totals
  2. **Line Items**: Data table with all employee line items, editable column configuration
  3. **Download**: XLSX/CSV/PDF button
  4. **Configuration**: "Customize columns" modal
- **Column configuration UI**:
  - Multi-select checklist of all available fields
  - Drag-and-drop reordering
  - Save as template name input
  - "Apply" and "Cancel" buttons

---

## Step 7: Required-Fields Matrix

### Employee Form

| Field | Mandatory | Conditionally Required | Optional | Missing (Should Be Required) |
|-------|-----------|----------------------|----------|----------------------------|
| `status` | ✅ | | | |
| `employmentType` | ✅ | | | |
| `salary` | ✅ (if permanent) | | | |
| `currency` | ✅ | | | defaults to "USD" |
| `hireDate` | ✅ | | | |
| `orgDepartmentId` | ✅ (for active employees) | | | |
| `orgDesignationId` | ✅ (for active employees) | | | |
| `reportingManagerId` | ❌ | | | |
| `dateOfBirth` | ❌ | | | |
| `gender` | ❌ | | | |
| `emergencyContactName` | ✅ | | | |
| `emergencyContactPhone` | ✅ | | | |
| `bankAccountName` | ✅ (if permanent) | | | |
| `bankAccountNumber` | ✅ (if permanent) | | | |
| `panNumber` | ✅ (if salary > 0) | | | **Should be required for all with salary** |
| `aadhaarNumber` | ❌ | | | (India-specific) |
| `passportNumber` | ❌ | | | (international only) |
| `visaStatus` | ❌ | | | (if foreign national) |
| `workPermitNumber` | ❌ | | | (if foreign national) |

### Leave Form

| Field | Mandatory | Conditionally Required | Optional | Missing |
|-------|-----------|----------------------|----------|---------|
| `employeeId` | ✅ | | | |
| `type` | ✅ | | | |
| `startDate` | ✅ | | | |
| `endDate` | ✅ | | | Must >= startDate |
| `daysRequested` | ⚠️ | Auto-calculated from dates | | |
| `reason` | ❌ | | | |
| `delegationTo` | ❌ | | | |

### Timesheet Form

| Field | Mandatory | Conditionally Required | Optional | Missing |
|-------|-----------|----------------------|----------|---------|
| `employeeId` | ✅ | | | |
| `date` | ✅ | | | |
| `hoursWorked` | ✅ | | | |
| `overtimeHours` | ⚠️ | Calculated from total | | |
| `description` | ❌ | | | |

### Payroll Export Form

| Field | Mandatory | Conditionally Required | Optional | Missing |
|-------|-----------|----------------------|----------|---------|
| `exportName` | ✅ | | | |
| `exportType` | ✅ | | | |
| `periodStart` | ✅ | | | |
| `periodEnd` | ✅ | | | Must >= periodStart |
| `columnConfig` | ⚠️ | Default config applied | | |

---

## Step 8: Organization and Navigation Proposal

### Module Navigation Hierarchy
```
NegBuy ERP
├─ CRM
│   ├─ Leads
│   ├─ Emails
│   ├─ Tasks
│   ├─ Teams
│   └─ Templates
├─ CMS
│   ├─ Websites
│   ├─ Products
│   ├─ Blogs
│   └─ Pages
├─ HRMS  ← NEW
│   ├─ Employees
│   │   ├─ List
│   │   └─ Create/Edit
│   ├─ Contracts
│   │   ├─ List
│   │   └─ Create/Edit
│   ├─ Leave
│   │   ├─ Requests
│   │   └─ Approvals
│   ├─ Attendance
│   │   ├─ Daily Capture
│   │   └─ Bulk Update
│   ├─ Timesheets
│   │   ├─ Create/Submit/Approve
│   │   └─ History
│   └─ Payroll Exports
│       ├─ List
│       └─ Generate/Download
```

### Top-Level Navigation (App Shell)
```
Dashboard | CRM | CMS | HRMS | Settings | Help
```

### HRMS Sub-Navigation (when module selected)
- Employees
- Contracts
- Leave
- Attendance
- Timesheets
- Payroll Exports

### Naming Conventions
- **API routes**: `/api/v1/hrs/{resource}` (kebab-case in URL, camelCase in code)
- **Component filenames**: PascalCase (e.g., `EmployeeForm.tsx`, `LeaveList.tsx`)
- **Enum values**: UPPER_SNAKE_CASE in DB/SQL, PascalCase in UI
- **File naming**: Lowercase with hyphens for exports, camelCase for modules

### Before → After Grouping
- **Before**: HR data non-existent, module "planned" only
- **After**: Full HRMS module with 7 sub-modules, 25+ API endpoints, complete UI screens, audit trail, RBAC permissions

---

## Step 9: Security and Compliance

### Role-Based Access Control

| Screen/Action | Super Admin | HR Admin | HR Manager | Employee |
|--------------|-------------|----------|------------|----------|
| View employee list | ✅ | ✅ | ✅ | ❌ |
| Create employee | ❌ | ✅ | ✅ | ❌ |
| Edit own profile | ✅ | ✅ | ✅ | ✅ |
| Terminate employee | ❌ | ✅ | ❌ | ❌ |
| View contract list | ✅ | ✅ | ✅ | ❌ |
| Create contract | ❌ | ✅ | ✅ | ❌ |
| Approve leave | ❌ | ✅ | ✅ | ❌ |
| Reject leave | ❌ | ✅ | ✅ | ❌ |
| View attendance | ✅ | ✅ | ✅ | ❌ |
| Submit timesheet | ❌ | ❌ | ❌ | ✅ (own only) |
| Approve timesheet | ❌ | ✅ | ✅ | ❌ |
| Generate payroll export | ❌ | ✅ | ✅ | ❌ |
| View payroll export | ✅ | ✅ | ✅ | ❌ |

### Sensitive Data Handling

**Bank Data** (bankAccountName, bankAccountNumber):
- Encrypted at rest (PostgreSQL `pgcrypto` or application-level encryption)
- Only HR admin/manager viewable
- Employee can view own bank details
- Masked in UI: `**********1234`

**Tax Data** (PAN, salary, bank details):
- SSL/TLS in transit (Next.js HTTPS)
- At rest encryption via Prisma/datasource config
- Audit log every access/view

**ID Data** (Aadhaar, passport):
- Restricted to HR admin only
- Never displayed in full in UI
- Masked: `AAA****

**Salary Data**:
- HR admin/manager viewable
- Employee views own salary only
- Payroll exports contain all employee data (access controlled by role)

### Encryption at Rest and in Transit
- **In transit**: All API calls via HTTPS (Next.js default, `next.config.ts` `forceHttpMindRedirect: true`)
- **At rest**: PostgreSQL configured with `password_encryption = on`; application-level sensitive field encryption via `pgpEncrypt`/`pgpDecrypt` from `pgp` package
- **Prisma schema**: `salary` stored as `@db.Decimal(12,2)`; no plaintext password hashes in HRMS (separate auth system)

### Audit Logging for All HR Actions
- **Every API call** writes to `AuditLog` model:
  - `actorId` (the user who performed the action)
  - `action` (e.g., "employee.create", "leave.approve", "payrollexport.generate")
  - `entity` (e.g., "Employee", "Leave", "PayrollExport")
  - `entityId` (the record ID)
  - `meta` (JSON with relevant details: `{fields, department, status, count}`)
  - `createdAt` (automatic)
- **Immutable**: Audit logs cannot be deleted (only read)
- **Retention**: 365 days minimum, configurable via environment variable
- **GDPR/Compliance**: No password/OTP/token in audit meta; only reference IDs and statuses

### Data Retention and Deletion Rules
- **Employee records**: Retained for 7 years after `EXITED` status (legal requirement)
- **Leave records**: Retained for 3 years after financial year end
- **Attendance records**: Retained for 2 years
- **Timesheets**: Retained for 3 years (tax requirement)
- **Payroll exports**: Retained for 7 years (audit requirement)
- **Documents**: Retained per company policy; `expiryDate` triggers automatic archival
- **Soft delete**: All HRMS records use status transitions rather than hard `DELETE`
- **Permanent delete**: Only via admin tool with confirmation, logs the deletion event

### GDPR/Compliance Features
- **Right to be forgotten**: Employee EXITED status + anonymize personal data after 7 years
- **Data export**: Payroll export provides employee data in CSV/XLSX/PDF
- **Consent records**: Not in MVP scope; future feature
- **Data access logs**: Every view/edit writes audit entry

---

## Step 10: Reports and Exports

### Available Reports

| Report Type | Filters | Output | Features |
|-------------|---------|--------|----------|
| **Attendance Report** | Employee, date range, state, source | CSV/XLSX | Per-employee breakdown, daily summary, weekly summary, filter by leave status |
| **Leave Report** | Employee, type, status, date range | CSV/XLSX | Leave balance per employee, type-wise summary, approval workflow status, pending approvals count |
| **Headcount Report** | Department, designation, date range, employment type | CSV/XLSX | Per-department headcount, gender ratio, employment type distribution, joining/leaving trends |
| **Org Chart** | None ( hierarchical ) | Interactive HTML | Drag-to-reparent, filter by department, zoom, export as PNG |
| **Payroll Export** | Period, type, column config | CSV/XLSX/PDF | Configurable columns, saved templates, scheduled exports, line item detail view |
| **Overtime Report** | Employee, period, status | CSV/XLSX | Overtime hours per employee, department-wise, approval workflow, cost analysis |

### Filters and Saved Views
- **Per-report filters**: Saved as user preferences (stored in browser `localStorage` or backend profile)
- **Saved views**: "My team", "Pending approvals", "High overtime", "All employees"
- **Filter persistence**: Last 5 filter combinations remembered per user
- **Shared views**: HR admins can share views with other HR users

### Export Column Configuration
- **Configurable fields** (per payroll export type):
  - Employee name, ID
  - Base salary, overtime pay
  - Bonuses, allowances
  - Tax amount, insurance
  - Loan repayment, other deductions
  - **Net pay** (always included)
  - Custom text fields
- **Column reordering**: Drag-and-drop to rearrange
- **Width adjustment**: User-defined column widths
- **Saved templates**: "Standard payroll", "Executive summary", "Department detail"
- **Default template**: Includes all fields in standard order

### Scheduled Exports
- **Cron expressions**: "Every month 1st", "Every Friday 5 PM", "Last day of month"
- **Recipient email**: Where to send the exported file
- **Frequency**: One-time, daily, weekly, monthly
- **History**: Log of all scheduled exports with status (pending, running, completed, failed)
- **Override**: Individual export can override scheduled settings

### Audit Trail for Exports
- Every export writes: `payrollexport.generate` audit entry
- Includes: `recordCount`, `totalGross`, `totalNet`, `exportType`, `generatedBy`
- Export file itself logged with hash for integrity verification
- Export access logged (who downloaded, when)

---

## Step 11: Prioritized Build Plan

### Phase 1: P0 (Minimum Viable Product) - Core HRMS
**Effort**: ~2 weeks  
**Focus**: Employee lifecycle basics, leave approval, attendance capture

| Feature | API | UI | Priority |
|---------|-----|-----|----------|
| Employee CRUD (DRAFT/ACTIVE only) | ✅ | ✅ | P0 |
| Org department & designation assignment | ✅ | ✅ | P0 |
| Leave request creation & PENDING status | ✅ | ✅ | P0 |
| Leave approval by HR admin/manager | ✅ | ✅ | P0 |
| Attendance manual capture | ✅ | ✅ | P0 |
| Basic employee listing with filters | ✅ | ✅ | P0 |
| **Subtotal** | 7 endpoints | 3 screens | |

### Phase 2: P1 ( essential Enhancements)
**Effort**: ~1.5 weeks  
**Focus**: Contracts, document management, timesheets

| Feature | API | UI | Priority |
|---------|-----|-----|----------|
| Contract create/manage with overlap check | ✅ | ✅ | P1 |
| Document upload, categorization, versioning | ✅ | ✅ | P1 |
| Timesheet DRAFT/SUBMITT/APPROVE flow | ✅ | ✅ | P1 |
| Employee self-profile edit | ✅ | ✅ | P1 |
| **Subtotal** | 5 endpoints | 3 screens | |

### Phase 3: P2 (Quality of Life)
**Effort**: ~1 week  
**Focus**: Bulk actions, advanced filtering, reports

| Feature | API | UI | Priority |
|---------|-----|-----|----------|
| Bulk employee status update | ✅ | ✅ | P2 |
| Advanced leave filtering (type, status, date range) | ✅ | ✅ | P2 |
| Attendance bulk update | ✅ | ✅ | P2 |
| Timesheet edit/submit/reject flow | ✅ | ✅ | P2 |
| Basic attendance reports (present/absent counts) | ✅ | ✅ | P2 |
| **Subtotal** | 4 endpoints | 3 screens | |

### Phase 4: P3 (Polish & Extensions)
**Effort**: ~2 weeks  
**Focus**: Payroll exports, org chart, extensions

| Feature | API | UI | Priority |
|---------|-----|-----|----------|
| Payroll export generation (CSV/XLSX/PDF) | ✅ | ✅ | P3 |
| Org chart visualization | ❌ (manual) | ✅ | P3 |
| Overtime tracking & approval | ✅ | ✅ | P3 |
| Payroll line item details | ✅ | ✅ | P3 |
| Employee offboarding checklist | ✅ | ✅ | P3 |
| **Subtotal** | 3 endpoints | 3 screens | |

### Milestones
- **M1**: Week 2 - P0 shippable: Employee mgmt + leave approval
- **M2**: Week 4 - P1 shippable: Full cycle (hire → contract → leave → attendance → timesheet)
- **M3**: Week 6 - P2 shippable: Bulk actions + basic reports
- **M4**: Week 8 - P3 shippable: Payroll exports + org chart + overtime

### Top 10 Highest-Impact Items (Ship First)
1. **Employee profile creation** - Foundation for all HR data
2. **Leave request creation & approval workflow** - Core HR process, high frequency
3. **Attendance capture** - Daily operational need
4. **Timesheet submission flow** - Payroll prerequisite
5. **Contract management** - Legal compliance
6. **Document management** - Compliance and record-keeping
7. **Employee listing with filters** - UI foundation for all HR ops
8. **Bulk status updates** - Efficiency for HR admins
9. **Payroll export generation** - Financial accuracy
10. **Org department/designation hierarchy** - Organizational structure

### Open Questions (to be resolved)
1. **Prisma schema generation**: Field name conflicts between original models and HRMS need resolution (consider using `@@map` or separate schema)
2. **Leave accrual policy**: Detailed balance calculation logic needs company policy input
3. **Overtime rate calculation**: Company-specific rates (1.5x, 2x, etc.)
4. **Document storage**: Cloudinary vs S3 vs local storage configuration
5. **Shift roster pattern**: Weekly off days, rotation patterns company-specific
6. **Payroll tax configuration**: Fixed 20% or progressive brackets?
7. **Employment type differentiation**: Contractor onboarding vs permanent differences
8. **Geographical compliance**: Different countries/regions have different labor laws
9. **Integration with payroll provider**: External integration (e.g., Gusto, ADP) API connections
10. **Employee self-service portal**: Separate portal vs embedded in main app

---

## Build Roadmap: Phases, Milestones, and What Ships First

### Phase 1 (Weeks 1-2): P0 Core
- **Milestone M1**: Employee CRUD + leave approval flow
- **Ships**: Employee list/create/edit, leave request submit/approve, basic attendance
- **Success metric**: 50+ employees onboarding, 20+ leave requests processed

### Phase 2 (Weeks 3-4): P1 Essentials
- **Milestone M2**: Full hire-to-onboard cycle
- **Ships**: Contracts, documents, timesheets, self-profile edit
- **Success metric**: 30+ contracts managed, 50+ documents uploaded, 30+ timesheets submitted

### Phase 3 (Weeks 5-6): P2 Quality
- **Milestone M3**: Bulk operations + reports
- **Ships**: Bulk updates, advanced filters, attendance reports, headcount reports
- **Success metric**: 10+ bulk operations, 5+ saved filter views, 3+ report types run

### Phase 4 (Weeks 7-8): P3 Polish
- **Milestone M4**: Complete HRMS module
- **Ships**: Payroll exports, org chart, overtime, offboarding
- **Success metric**: 1+ payroll exports generated, org chart viewed 20+ times, 10+ overtime requests processed

### Post-Launch (Weeks 9-12)
- User feedback collection
- Performance optimization
- Additional integrations (payroll provider, time & attendance devices)
- Compliance updates based on regional laws

---

## Top 10 Highest-Impact Items to Implement First
1. **Employee profile creation** - Without this, no HR data exists
2. **Leave request workflow** - Most frequently used HR process
3. **Attendance capture** - Daily operational necessity
4. **Timesheet submission** - Prerequisite for payroll accuracy
5. **Contract management** - Legal compliance requirement
6. **Document management** - Audit and compliance records
7. **Employee listing with filters** - Navigation foundation
8. **Bulk status updates** - HR admin efficiency
9. **Payroll export generation** - Financial accuracy and reporting
10. **Org structure (departments/designations)** - Organizational visibility

---

## Open Questions (Requiring Resolution)
1. Prisma schema generation conflicts - needs technical resolution
2. Leave accrual policy details - requires HR policy input
3. Overtime rate configuration - company-specific rates
4. Document storage backend - Cloudinary/S3/local
5. Shift roster patterns - company-specific schedules
6. Payroll tax setup - fixed vs progressive brackets
7. Employment type differentiation - onboarding rules
8. Geo-compliance handling - multi-region legalities
9. External payroll integration - API connections
10. Self-service portal scope - embedded vs separate

---