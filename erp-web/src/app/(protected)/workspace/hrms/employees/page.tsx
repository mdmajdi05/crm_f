"use client";

import { AlertCircle, Plus, Search, UserCheck, UserPlus, Users, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import {
  EmployeeFormFields,
  type EmployeeFormValues,
  employeeFormPayload,
  emptyEmployeeForm,
} from "@/features/hrms/employee-form";
import {
  EMPLOYEE_STATUS_LABEL,
  EMPLOYEE_STATUS_TONE,
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPE_LABEL,
  EMPLOYMENT_TYPES,
  errorText,
} from "@/features/hrms/ui";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateHrEmployeeMutation,
  useGetHrDashboardQuery,
  useGetHrDepartmentsQuery,
  useGetHrDesignationsQuery,
  useGetHrEmployeesQuery,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { HrEmployee, HrEmployeeStatus, HrEmploymentType } from "@/types/hrms";

export default function HrmsEmployeesPage() {
  const currentUser = useCurrentUser();
  const me = currentUser.me;
  const router = useRouter();
  const dispatch = useAppDispatch();
  const allowed = can(me, "hrms.employees.view");
  const canManage = can(me, "hrms.employees.manage");

  const [statusTab, setStatusTab] = useState<"ALL" | HrEmployeeStatus>("ALL");
  const [departmentId, setDepartmentId] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<EmployeeFormValues>(emptyEmployeeForm);

  const { data: dashboard } = useGetHrDashboardQuery(undefined, { skip: !allowed });
  const { data: departments = [] } = useGetHrDepartmentsQuery(undefined, { skip: !allowed });
  const { data: designations = [] } = useGetHrDesignationsQuery(undefined, { skip: !allowed });
  const { data: allEmployees = [] } = useGetHrEmployeesQuery(undefined, { skip: !allowed });
  const {
    data: employees = [],
    isLoading,
    isError,
    isFetching,
  } = useGetHrEmployeesQuery(
    {
      q: search.trim() || undefined,
      status: statusTab === "ALL" ? undefined : statusTab,
      departmentId: departmentId || undefined,
      employmentType: (employmentType || undefined) as HrEmploymentType | undefined,
    },
    { skip: !allowed },
  );
  const [createEmployee] = useCreateHrEmployeeMutation();

  if (!allowed) {
    return (
      <AccessDenied
        title="People directory is not available"
        description="Your role does not include HRMS employee records."
      />
    );
  }

  const statusCounts = new Map(
    (dashboard?.statusBreakdown ?? []).map((row) => [row.status, row.count] as const),
  );

  function openCreate() {
    setForm(emptyEmployeeForm());
    setCreateOpen(true);
  }

  async function submitCreate() {
    const missing = [
      !form.employeeCode.trim() && "employee code",
      !form.firstName.trim() && "first name",
      !form.lastName.trim() && "last name",
      !form.workEmail.trim() && "work email",
      !form.joinDate && "join date",
      !form.location.trim() && "location",
    ].filter(Boolean);
    if (missing.length > 0) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Missing required fields",
          description: `Please add: ${missing.join(", ")}.`,
        }),
      );
      return;
    }
    setSaving(true);
    try {
      const created = await createEmployee(employeeFormPayload(form, "create")).unwrap();
      setCreateOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Employee created",
          description: `${created.firstName} ${created.lastName} · ${created.employeeCode}`,
        }),
      );
      router.push(`/workspace/hrms/employees/${created.id}`);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not create employee",
          description: errorText(error),
        }),
      );
    } finally {
      setSaving(false);
    }
  }

  const columns: Column<HrEmployee>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (employee) => (
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ds-accent-soft)] text-xs font-semibold text-[var(--ds-accent)]">
            {employee.firstName.charAt(0)}
            {employee.lastName.charAt(0)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">
              {employee.firstName} {employee.lastName}
            </p>
            <p className="truncate text-xs text-muted">
              {employee.employeeCode} · {employee.workEmail}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      cell: (employee) => (
        <div>
          <p className="text-sm text-ink">{employee.designationTitle ?? "—"}</p>
          <p className="text-xs text-muted">{employee.departmentName ?? "Unassigned"}</p>
        </div>
      ),
    },
    {
      key: "manager",
      header: "Manager",
      cell: (employee) => <span className="text-xs text-muted">{employee.managerName ?? "—"}</span>,
    },
    {
      key: "location",
      header: "Location",
      cell: (employee) => (
        <div>
          <p className="text-xs text-ink">{employee.location}</p>
          <p className="text-[11px] text-muted">{EMPLOYMENT_TYPE_LABEL[employee.employmentType]}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (employee) => (
        <Badge tone={EMPLOYEE_STATUS_TONE[employee.status]} dot>
          {EMPLOYEE_STATUS_LABEL[employee.status]}
        </Badge>
      ),
    },
    {
      key: "joined",
      header: "Joined",
      cell: (employee) => (
        <span className="whitespace-nowrap text-xs text-muted">
          {formatDate(employee.joinDate)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="People"
        eyebrow="HRMS"
        description={
          canManage
            ? "Employee profiles, documents, contracts and lifecycle status across the organisation."
            : "Employee profiles visible in your reporting scope."
        }
        actions={
          canManage ? (
            <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
              New employee
            </Button>
          ) : (
            <Badge tone="brand">Read only</Badge>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Headcount"
          value={dashboard?.headcount ?? employees.length}
          hint="In your scope"
          icon={Users}
          tone="brand"
        />
        <StatCard
          label="Active"
          value={dashboard?.activeCount ?? 0}
          hint="Active, confirmed or probation"
          icon={UserCheck}
          tone="success"
        />
        <StatCard
          label="On probation"
          value={dashboard?.onProbationCount ?? 0}
          hint="Probation period running"
          icon={UserPlus}
          tone="warning"
        />
        <StatCard
          label="Exited"
          value={dashboard?.exitedCount ?? 0}
          hint="Archived employees"
          icon={UsersRound}
          tone="neutral"
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-card xl:flex-row xl:items-center">
        <Tabs
          ariaLabel="Employee status"
          className="shadow-none"
          items={[
            {
              id: "ALL",
              label: "All",
              count: dashboard?.headcount ?? allEmployees.length,
            },
            ...EMPLOYEE_STATUSES.map((status) => ({
              id: status,
              label: EMPLOYEE_STATUS_LABEL[status],
              count: statusCounts.get(status) ?? 0,
            })),
          ]}
          value={statusTab}
          onChange={(value) => setStatusTab(value as "ALL" | HrEmployeeStatus)}
        />
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:justify-end">
          <div className="sm:w-56">
            <Input
              aria-label="Search employees"
              placeholder="Search name, code, email"
              leftIcon={<Search className="size-4" aria-hidden="true" />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="sm:w-44">
            <Select
              aria-label="Filter by department"
              placeholder="All departments"
              value={departmentId}
              options={departments
                .filter((department) => department.isActive)
                .map((department) => ({ value: department.id, label: department.name }))}
              onChange={(event) => setDepartmentId(event.target.value)}
            />
          </div>
          <div className="sm:w-40">
            <Select
              aria-label="Filter by employment type"
              placeholder="All types"
              value={employmentType}
              options={EMPLOYMENT_TYPES.map((type) => ({
                value: type,
                label: EMPLOYMENT_TYPE_LABEL[type],
              }))}
              onChange={(event) => setEmploymentType(event.target.value)}
            />
          </div>
        </div>
      </div>

      {isError ? (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700"
        >
          <AlertCircle className="size-4" aria-hidden="true" />
          Could not load employees. {isFetching ? "Retrying…" : ""}
        </p>
      ) : null}

      <DataTable
        columns={columns}
        rows={employees}
        loading={isLoading}
        getRowId={(employee) => employee.id}
        caption="Employees in scope"
        onRowClick={(employee) => router.push(`/workspace/hrms/employees/${employee.id}`)}
        emptyIcon={UsersRound}
        emptyTitle="No employees match this view"
        emptyDescription="Adjust the filters or create a new employee record."
        emptyAction={
          canManage ? (
            <Button variant="outline" onClick={openCreate}>
              Create an employee
            </Button>
          ) : undefined
        }
      />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New employee"
        description="Create a people record. Status transitions, documents and contracts are managed from the profile."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitCreate}>
              Create employee
            </Button>
          </>
        }
      >
        <EmployeeFormFields
          mode="create"
          values={form}
          onChange={(patch) => setForm((current) => ({ ...current, ...patch }))}
          departments={departments}
          designations={designations}
          employees={allEmployees}
        />
      </Modal>
    </div>
  );
}
