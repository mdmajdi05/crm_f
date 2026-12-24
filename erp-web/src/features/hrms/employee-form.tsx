"use client";

import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type {
  HrDepartment,
  HrDesignation,
  HrEmployee,
  HrEmployeeStatus,
  HrEmploymentType,
} from "@/types/hrms";
import {
  EMPLOYEE_STATUS_LABEL,
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPE_LABEL,
  EMPLOYMENT_TYPES,
  todayIso,
} from "./ui";

export interface EmployeeFormValues {
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  personalEmail: string;
  phone: string;
  altPhone: string;
  dateOfBirth: string;
  gender: string;
  maritalStatus: string;
  bloodGroup: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  emergencyContactName: string;
  emergencyRelation: string;
  emergencyContactPhone: string;
  bankName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  taxId: string;
  nationalId: string;
  photoUrl: string;
  departmentId: string;
  designationId: string;
  managerId: string;
  location: string;
  employmentType: HrEmploymentType;
  status: HrEmployeeStatus;
  joinDate: string;
  probationEndDate: string;
  confirmationDate: string;
  notes: string;
}

export function emptyEmployeeForm(): EmployeeFormValues {
  return {
    employeeCode: "",
    firstName: "",
    lastName: "",
    workEmail: "",
    personalEmail: "",
    phone: "",
    altPhone: "",
    dateOfBirth: "",
    gender: "",
    maritalStatus: "",
    bloodGroup: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "",
    emergencyContactName: "",
    emergencyRelation: "",
    emergencyContactPhone: "",
    bankName: "",
    bankAccountNumber: "",
    bankIfsc: "",
    taxId: "",
    nationalId: "",
    photoUrl: "",
    departmentId: "",
    designationId: "",
    managerId: "",
    location: "London",
    employmentType: "FULL_TIME",
    status: "DRAFT",
    joinDate: todayIso(),
    probationEndDate: "",
    confirmationDate: "",
    notes: "",
  };
}

function dayValue(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : "";
}

export function employeeToForm(
  employee: HrEmployee,
  managerIdOverride?: string,
): EmployeeFormValues {
  return {
    employeeCode: employee.employeeCode,
    firstName: employee.firstName,
    lastName: employee.lastName,
    workEmail: employee.workEmail,
    personalEmail: employee.personalEmail ?? "",
    phone: employee.phone ?? "",
    altPhone: employee.altPhone ?? "",
    dateOfBirth: dayValue(employee.dateOfBirth),
    gender: employee.gender ?? "",
    maritalStatus: employee.maritalStatus ?? "",
    bloodGroup: employee.bloodGroup ?? "",
    addressLine1: employee.addressLine1 ?? "",
    addressLine2: employee.addressLine2 ?? "",
    city: employee.city ?? "",
    state: employee.state ?? "",
    postalCode: employee.postalCode ?? "",
    country: employee.country ?? "",
    emergencyContactName: employee.emergencyContactName ?? "",
    emergencyRelation: employee.emergencyRelation ?? "",
    emergencyContactPhone: employee.emergencyContactPhone ?? "",
    bankName: employee.bankName ?? "",
    bankAccountNumber: employee.bankAccountNumber ?? "",
    bankIfsc: employee.bankIfsc ?? "",
    taxId: employee.taxId ?? "",
    nationalId: employee.nationalId ?? "",
    photoUrl: employee.photoUrl ?? "",
    departmentId: employee.departmentId ?? "",
    designationId: employee.designationId ?? "",
    managerId: managerIdOverride ?? employee.managerId ?? "",
    location: employee.location,
    employmentType: employee.employmentType,
    status: employee.status,
    joinDate: dayValue(employee.joinDate),
    probationEndDate: dayValue(employee.probationEndDate),
    confirmationDate: dayValue(employee.confirmationDate),
    notes: employee.notes ?? "",
  };
}

const OPTIONAL_FIELDS = [
  "personalEmail",
  "phone",
  "altPhone",
  "dateOfBirth",
  "gender",
  "maritalStatus",
  "bloodGroup",
  "addressLine1",
  "addressLine2",
  "city",
  "state",
  "postalCode",
  "country",
  "emergencyContactName",
  "emergencyRelation",
  "emergencyContactPhone",
  "bankName",
  "bankAccountNumber",
  "bankIfsc",
  "taxId",
  "nationalId",
  "photoUrl",
  "probationEndDate",
  "confirmationDate",
  "notes",
] as const;

export function employeeFormPayload(
  values: EmployeeFormValues,
  mode: "create" | "update",
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    employeeCode: values.employeeCode.trim().toUpperCase(),
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    workEmail: values.workEmail.trim().toLowerCase(),
    location: values.location.trim(),
    employmentType: values.employmentType,
    joinDate: values.joinDate,
    departmentId: values.departmentId || null,
    designationId: values.designationId || null,
    managerId: values.managerId || null,
  };
  for (const field of OPTIONAL_FIELDS) {
    const raw = values[field].trim();
    payload[field] = raw ? raw : null;
  }
  if (mode === "create") payload.status = values.status;
  return payload;
}

interface EmployeeFormFieldsProps {
  values: EmployeeFormValues;
  mode: "create" | "update";
  onChange: (patch: Partial<EmployeeFormValues>) => void;
  departments: HrDepartment[];
  designations: HrDesignation[];
  employees: HrEmployee[];
  selfId?: string;
}

export function EmployeeFormFields({
  values,
  mode,
  onChange,
  departments,
  designations,
  employees,
  selfId,
}: EmployeeFormFieldsProps) {
  const managerOptions = employees
    .filter((employee) => employee.id !== selfId && employee.status !== "EXITED")
    .map((employee) => ({
      value: employee.id,
      label: `${employee.firstName} ${employee.lastName} · ${employee.employeeCode}`,
    }));

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <h3 className="text-xs font-semibold text-brand-700">Employment</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Employee code"
            required
            value={values.employeeCode}
            onChange={(event) => onChange({ employeeCode: event.target.value })}
            placeholder="EMP-0011"
          />
          <Input
            label="Work email"
            type="email"
            required
            value={values.workEmail}
            onChange={(event) => onChange({ workEmail: event.target.value })}
            placeholder="name@negbuy.example"
          />
          <Input
            label="First name"
            required
            value={values.firstName}
            onChange={(event) => onChange({ firstName: event.target.value })}
          />
          <Input
            label="Last name"
            required
            value={values.lastName}
            onChange={(event) => onChange({ lastName: event.target.value })}
          />
          <Select
            label="Department"
            placeholder="Unassigned"
            value={values.departmentId}
            options={departments
              .filter((department) => department.isActive)
              .map((department) => ({ value: department.id, label: department.name }))}
            onChange={(event) => onChange({ departmentId: event.target.value })}
          />
          <Select
            label="Designation"
            placeholder="Unassigned"
            value={values.designationId}
            options={designations
              .filter(
                (designation) =>
                  designation.isActive &&
                  (!values.departmentId || designation.departmentId === values.departmentId),
              )
              .map((designation) => ({ value: designation.id, label: designation.title }))}
            onChange={(event) => onChange({ designationId: event.target.value })}
          />
          <Select
            label="Reporting manager"
            placeholder="No manager"
            value={values.managerId}
            options={managerOptions}
            onChange={(event) => onChange({ managerId: event.target.value })}
          />
          <Select
            label="Employment type"
            value={values.employmentType}
            options={EMPLOYMENT_TYPES.map((type) => ({
              value: type,
              label: EMPLOYMENT_TYPE_LABEL[type],
            }))}
            onChange={(event) =>
              onChange({ employmentType: event.target.value as HrEmploymentType })
            }
          />
          <Input
            label="Location"
            required
            value={values.location}
            onChange={(event) => onChange({ location: event.target.value })}
            placeholder="London"
          />
          {mode === "create" ? (
            <Select
              label="Initial status"
              value={values.status}
              options={EMPLOYEE_STATUSES.filter((status) =>
                ["DRAFT", "ACTIVE", "PROBATION", "CONFIRMED"].includes(status),
              ).map((status) => ({ value: status, label: EMPLOYEE_STATUS_LABEL[status] }))}
              onChange={(event) => onChange({ status: event.target.value as HrEmployeeStatus })}
            />
          ) : null}
          <Input
            label="Join date"
            type="date"
            required
            value={values.joinDate}
            onChange={(event) => onChange({ joinDate: event.target.value })}
          />
          <Input
            label="Probation end date"
            type="date"
            value={values.probationEndDate}
            onChange={(event) => onChange({ probationEndDate: event.target.value })}
          />
          <Input
            label="Confirmation date"
            type="date"
            value={values.confirmationDate}
            onChange={(event) => onChange({ confirmationDate: event.target.value })}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-xs font-semibold text-brand-700">Contact &amp; personal</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Personal email"
            type="email"
            value={values.personalEmail}
            onChange={(event) => onChange({ personalEmail: event.target.value })}
          />
          <Input
            label="Phone"
            value={values.phone}
            onChange={(event) => onChange({ phone: event.target.value })}
          />
          <Input
            label="Alternate phone"
            value={values.altPhone}
            onChange={(event) => onChange({ altPhone: event.target.value })}
          />
          <Input
            label="Date of birth"
            type="date"
            value={values.dateOfBirth}
            onChange={(event) => onChange({ dateOfBirth: event.target.value })}
          />
          <Select
            label="Gender"
            placeholder="Not specified"
            value={values.gender}
            options={[
              { value: "MALE", label: "Male" },
              { value: "FEMALE", label: "Female" },
              { value: "OTHER", label: "Other" },
              { value: "PREFER_NOT_TO_SAY", label: "Prefer not to say" },
            ]}
            onChange={(event) => onChange({ gender: event.target.value })}
          />
          <Input
            label="Marital status"
            value={values.maritalStatus}
            onChange={(event) => onChange({ maritalStatus: event.target.value })}
          />
          <Input
            label="Blood group"
            value={values.bloodGroup}
            onChange={(event) => onChange({ bloodGroup: event.target.value })}
          />
          <Input
            label="Photo URL"
            value={values.photoUrl}
            onChange={(event) => onChange({ photoUrl: event.target.value })}
            placeholder="https://…"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Address line 1"
            value={values.addressLine1}
            onChange={(event) => onChange({ addressLine1: event.target.value })}
          />
          <Input
            label="Address line 2"
            value={values.addressLine2}
            onChange={(event) => onChange({ addressLine2: event.target.value })}
          />
          <Input
            label="City"
            value={values.city}
            onChange={(event) => onChange({ city: event.target.value })}
          />
          <Input
            label="State"
            value={values.state}
            onChange={(event) => onChange({ state: event.target.value })}
          />
          <Input
            label="Postal code"
            value={values.postalCode}
            onChange={(event) => onChange({ postalCode: event.target.value })}
          />
          <Input
            label="Country"
            value={values.country}
            onChange={(event) => onChange({ country: event.target.value })}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-xs font-semibold text-brand-700">Emergency contact</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Contact name"
            value={values.emergencyContactName}
            onChange={(event) => onChange({ emergencyContactName: event.target.value })}
          />
          <Input
            label="Relationship"
            value={values.emergencyRelation}
            onChange={(event) => onChange({ emergencyRelation: event.target.value })}
          />
          <Input
            label="Contact phone"
            value={values.emergencyContactPhone}
            onChange={(event) => onChange({ emergencyContactPhone: event.target.value })}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-xs font-semibold text-brand-700">
          Bank, tax &amp; identity{" "}
          <span className="font-medium normal-case tracking-normal text-muted">
            (masked for non-admin viewers)
          </span>
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Bank name"
            value={values.bankName}
            onChange={(event) => onChange({ bankName: event.target.value })}
          />
          <Input
            label="Account number"
            value={values.bankAccountNumber}
            onChange={(event) => onChange({ bankAccountNumber: event.target.value })}
          />
          <Input
            label="IFSC / routing"
            value={values.bankIfsc}
            onChange={(event) => onChange({ bankIfsc: event.target.value })}
          />
          <Input
            label="Tax ID"
            value={values.taxId}
            onChange={(event) => onChange({ taxId: event.target.value })}
          />
          <Input
            label="National ID"
            value={values.nationalId}
            onChange={(event) => onChange({ nationalId: event.target.value })}
          />
        </div>
        <Textarea
          label="Notes"
          rows={2}
          value={values.notes}
          onChange={(event) => onChange({ notes: event.target.value })}
        />
      </section>
    </div>
  );
}
