"use client";

import { Building2, GitBranch, Layers, Plus, Users } from "lucide-react";
import { useState } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "@/features/hrms/ui";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateHrDepartmentMutation,
  useCreateHrDesignationMutation,
  useDeleteHrDepartmentMutation,
  useDeleteHrDesignationMutation,
  useGetHrDepartmentsQuery,
  useGetHrDesignationsQuery,
  useGetHrEmployeesQuery,
  useUpdateHrDepartmentMutation,
  useUpdateHrDesignationMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { HrDepartment, HrDesignation, HrEmployee } from "@/types/hrms";

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

export default function HrmsOrgPage() {
  const currentUser = useCurrentUser();
  const me = currentUser.me;
  const dispatch = useAppDispatch();
  const allowed = can(me, "hrms.employees.view");
  const canManage = can(me, "hrms.org.manage");

  const [tab, setTab] = useState<"departments" | "designations" | "chart">("departments");
  const [deptOpen, setDeptOpen] = useState(false);
  const [desigOpen, setDesigOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deptForm, setDeptForm] = useState({
    name: "",
    code: "",
    description: "",
    headEmployeeId: "",
  });
  const [desigForm, setDesigForm] = useState({ title: "", level: "", departmentId: "" });

  const { data: departments = [], isLoading: loadingDepartments } = useGetHrDepartmentsQuery(
    { includeInactive: true },
    { skip: !allowed },
  );
  const { data: designations = [], isLoading: loadingDesignations } = useGetHrDesignationsQuery(
    { includeInactive: true },
    { skip: !allowed },
  );
  const { data: employees = [] } = useGetHrEmployeesQuery(undefined, { skip: !allowed });

  const [createDepartment] = useCreateHrDepartmentMutation();
  const [updateDepartment] = useUpdateHrDepartmentMutation();
  const [deleteDepartment] = useDeleteHrDepartmentMutation();
  const [createDesignation] = useCreateHrDesignationMutation();
  const [updateDesignation] = useUpdateHrDesignationMutation();
  const [deleteDesignation] = useDeleteHrDesignationMutation();

  if (!allowed) {
    return (
      <AccessDenied
        title="Org structure is not available"
        description="Your role does not include HRMS org data."
      />
    );
  }

  function notify(tone: "success" | "error", title: string, description?: string) {
    dispatch(pushToast({ tone, title, description }));
  }

  async function submitDepartment() {
    if (!deptForm.name.trim() || !deptForm.code.trim()) {
      notify("error", "Missing fields", "Department name and code are required.");
      return;
    }
    setSaving(true);
    try {
      await createDepartment({
        name: deptForm.name.trim(),
        code: deptForm.code.trim().toUpperCase(),
        description: deptForm.description.trim() || null,
        headEmployeeId: deptForm.headEmployeeId || null,
      }).unwrap();
      setDeptOpen(false);
      setDeptForm({ name: "", code: "", description: "", headEmployeeId: "" });
      notify("success", "Department created");
    } catch (err) {
      notify("error", "Could not create department", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitDesignation() {
    if (!desigForm.title.trim()) {
      notify("error", "Missing fields", "Designation title is required.");
      return;
    }
    setSaving(true);
    try {
      await createDesignation({
        title: desigForm.title.trim(),
        level: desigForm.level.trim() || null,
        departmentId: desigForm.departmentId || null,
      }).unwrap();
      setDesigOpen(false);
      setDesigForm({ title: "", level: "", departmentId: "" });
      notify("success", "Designation created");
    } catch (err) {
      notify("error", "Could not create designation", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function runConfirm() {
    if (!confirmState) return;
    setConfirming(true);
    try {
      await confirmState.run();
      setConfirmState(null);
    } finally {
      setConfirming(false);
    }
  }

  const departmentColumns: Column<HrDepartment>[] = [
    {
      key: "name",
      header: "Department",
      cell: (department) => (
        <div>
          <p className="text-sm font-medium text-ink">{department.name}</p>
          <p className="text-xs text-muted">
            {department.code}
            {department.description ? ` · ${department.description}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "headcount",
      header: "Employees",
      cell: (department) => <span className="text-sm text-ink">{department.employeesCount}</span>,
    },
    {
      key: "designations",
      header: "Designations",
      cell: (department) => (
        <span className="text-sm text-ink">{department.designationsCount}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (department) => (
        <Badge tone={department.isActive ? "success" : "neutral"} dot>
          {department.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            className: "text-right",
            headerClassName: "text-right",
            cell: (department: HrDepartment) =>
              department.isActive ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setConfirmState({
                      title: `Deactivate ${department.name}?`,
                      description:
                        "The department is hidden from new assignments. Existing employees keep their record.",
                      confirmLabel: "Deactivate",
                      run: async () => {
                        try {
                          await deleteDepartment(department.id).unwrap();
                          notify("success", "Department deactivated");
                        } catch (err) {
                          notify("error", "Could not deactivate department", errorText(err));
                        }
                      },
                    })
                  }
                >
                  Deactivate
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await updateDepartment({
                        id: department.id,
                        data: { isActive: true },
                      }).unwrap();
                      notify("success", "Department reactivated");
                    } catch (err) {
                      notify("error", "Could not reactivate department", errorText(err));
                    }
                  }}
                >
                  Reactivate
                </Button>
              ),
          },
        ]
      : []),
  ];

  const designationColumns: Column<HrDesignation>[] = [
    {
      key: "title",
      header: "Designation",
      cell: (designation) => (
        <div>
          <p className="text-sm font-medium text-ink">{designation.title}</p>
          <p className="text-xs text-muted">{designation.level ?? "No level"}</p>
        </div>
      ),
    },
    {
      key: "department",
      header: "Department",
      cell: (designation) => (
        <span className="text-sm text-ink">{designation.departmentName ?? "—"}</span>
      ),
    },
    {
      key: "employees",
      header: "Employees",
      cell: (designation) => <span className="text-sm text-ink">{designation.employeesCount}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (designation) => (
        <Badge tone={designation.isActive ? "success" : "neutral"} dot>
          {designation.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            className: "text-right",
            headerClassName: "text-right",
            cell: (designation: HrDesignation) =>
              designation.isActive ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setConfirmState({
                      title: `Deactivate ${designation.title}?`,
                      description: "The designation is hidden from new assignments.",
                      confirmLabel: "Deactivate",
                      run: async () => {
                        try {
                          await deleteDesignation(designation.id).unwrap();
                          notify("success", "Designation deactivated");
                        } catch (err) {
                          notify("error", "Could not deactivate designation", errorText(err));
                        }
                      },
                    })
                  }
                >
                  Deactivate
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await updateDesignation({
                        id: designation.id,
                        data: { isActive: true },
                      }).unwrap();
                      notify("success", "Designation reactivated");
                    } catch (err) {
                      notify("error", "Could not reactivate designation", errorText(err));
                    }
                  }}
                >
                  Reactivate
                </Button>
              ),
          },
        ]
      : []),
  ];

  const byManager = new Map<string | null, HrEmployee[]>();
  for (const employee of employees) {
    if (employee.status === "EXITED") continue;
    const key = employee.managerId ?? null;
    const list = byManager.get(key) ?? [];
    list.push(employee);
    byManager.set(key, list);
  }
  const knownIds = new Set(employees.map((employee) => employee.id));
  const roots = employees.filter(
    (employee) =>
      employee.status !== "EXITED" && (!employee.managerId || !knownIds.has(employee.managerId)),
  );

  function renderChart(managerId: string | null, depth: number): React.ReactNode {
    const reports = byManager.get(managerId) ?? [];
    if (reports.length === 0) return null;
    return (
      <ul className={depth > 0 ? "ml-5 mt-2 space-y-2 border-l border-line pl-4" : "space-y-2"}>
        {reports.map((employee) => (
          <li key={employee.id}>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-[var(--ds-accent-soft)] text-[11px] font-semibold text-[var(--ds-accent)]">
                {employee.firstName.charAt(0)}
                {employee.lastName.charAt(0)}
              </span>
              <span className="text-sm font-medium text-ink">
                {employee.firstName} {employee.lastName}
              </span>
              <span className="text-xs text-muted">
                {employee.designationTitle ?? "No designation"} ·{" "}
                {employee.departmentName ?? "Unassigned"}
              </span>
            </div>
            {depth < 8 ? renderChart(employee.id, depth + 1) : null}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Organisation"
        eyebrow="HRMS"
        description="Departments, designations and the reporting hierarchy."
        actions={
          canManage ? (
            tab === "departments" ? (
              <Button
                onClick={() => {
                  setDeptForm({ name: "", code: "", description: "", headEmployeeId: "" });
                  setDeptOpen(true);
                }}
                icon={<Plus className="size-4" aria-hidden="true" />}
              >
                New department
              </Button>
            ) : tab === "designations" ? (
              <Button
                onClick={() => {
                  setDesigForm({ title: "", level: "", departmentId: "" });
                  setDesigOpen(true);
                }}
                icon={<Plus className="size-4" aria-hidden="true" />}
              >
                New designation
              </Button>
            ) : null
          ) : (
            <Badge tone="brand">Read only</Badge>
          )
        }
      />

      <Tabs
        ariaLabel="Organisation sections"
        items={[
          { id: "departments", label: "Departments", count: departments.length },
          { id: "designations", label: "Designations", count: designations.length },
          { id: "chart", label: "Reporting chart" },
        ]}
        value={tab}
        onChange={(value) => setTab(value as "departments" | "designations" | "chart")}
      />

      {tab === "departments" ? (
        <DataTable
          columns={departmentColumns}
          rows={departments}
          loading={loadingDepartments}
          getRowId={(department) => department.id}
          emptyIcon={Building2}
          emptyTitle="No departments yet"
          emptyDescription="Create a department to organise employees and designations."
        />
      ) : null}

      {tab === "designations" ? (
        <DataTable
          columns={designationColumns}
          rows={designations}
          loading={loadingDesignations}
          getRowId={(designation) => designation.id}
          emptyIcon={Layers}
          emptyTitle="No designations yet"
          emptyDescription="Create a designation and attach it to a department."
        />
      ) : null}

      {tab === "chart" ? (
        <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="mb-4 flex items-center gap-2">
            <GitBranch className="size-4 text-brand-600" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-ink">Reporting hierarchy</h2>
            <Badge tone="neutral">
              {employees.filter((e) => e.status !== "EXITED").length} people
            </Badge>
          </div>
          {roots.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No active employees to chart.</p>
          ) : (
            <div className="space-y-3">
              {roots.map((root) => (
                <div key={root.id}>
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2">
                    <Users className="size-4 text-brand-600" aria-hidden="true" />
                    <span className="text-sm font-semibold text-ink">
                      {root.firstName} {root.lastName}
                    </span>
                    <span className="text-xs text-muted">
                      {root.designationTitle ?? "No designation"} ·{" "}
                      {root.departmentName ?? "Unassigned"}
                    </span>
                  </div>
                  {renderChart(root.id, 0)}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <Modal
        open={deptOpen}
        onClose={() => setDeptOpen(false)}
        title="New department"
        description="Departments group employees and designations."
        footer={
          <>
            <Button variant="outline" onClick={() => setDeptOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitDepartment}>
              Create department
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Name"
            required
            value={deptForm.name}
            onChange={(event) => setDeptForm({ ...deptForm, name: event.target.value })}
            placeholder="Finance"
          />
          <Input
            label="Code"
            required
            value={deptForm.code}
            onChange={(event) =>
              setDeptForm({ ...deptForm, code: event.target.value.toUpperCase() })
            }
            placeholder="FIN"
          />
          <Textarea
            label="Description"
            rows={2}
            value={deptForm.description}
            onChange={(event) => setDeptForm({ ...deptForm, description: event.target.value })}
          />
          <Select
            label="Department head"
            placeholder="No head assigned"
            value={deptForm.headEmployeeId}
            options={employees
              .filter((employee) => employee.status !== "EXITED")
              .map((employee) => ({
                value: employee.id,
                label: `${employee.firstName} ${employee.lastName} · ${employee.employeeCode}`,
              }))}
            onChange={(event) => setDeptForm({ ...deptForm, headEmployeeId: event.target.value })}
          />
        </div>
      </Modal>

      <Modal
        open={desigOpen}
        onClose={() => setDesigOpen(false)}
        title="New designation"
        description="Designations describe job titles and levels."
        footer={
          <>
            <Button variant="outline" onClick={() => setDesigOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitDesignation}>
              Create designation
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Title"
            required
            value={desigForm.title}
            onChange={(event) => setDesigForm({ ...desigForm, title: event.target.value })}
            placeholder="Finance Analyst"
          />
          <Input
            label="Level"
            value={desigForm.level}
            onChange={(event) => setDesigForm({ ...desigForm, level: event.target.value })}
            placeholder="L2"
          />
          <Select
            label="Department"
            placeholder="No department"
            value={desigForm.departmentId}
            options={departments
              .filter((department) => department.isActive)
              .map((department) => ({ value: department.id, label: department.name }))}
            onChange={(event) => setDesigForm({ ...desigForm, departmentId: event.target.value })}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={runConfirm}
        loading={confirming}
        title={confirmState?.title ?? ""}
        description={confirmState?.description ?? ""}
        confirmLabel={confirmState?.confirmLabel ?? "Confirm"}
      />
    </div>
  );
}
