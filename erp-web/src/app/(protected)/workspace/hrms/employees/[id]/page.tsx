"use client";

import {
  ArrowLeft,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Circle,
  FileText,
  Plus,
  Trash2,
  UserPen,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  EmployeeFormFields,
  type EmployeeFormValues,
  employeeFormPayload,
  employeeToForm,
  emptyEmployeeForm,
} from "@/features/hrms/employee-form";
import {
  CONTRACT_STATUS_TONE,
  CONTRACT_TYPES,
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUS_TONE,
  EMPLOYEE_STATUS_LABEL,
  EMPLOYEE_STATUS_TONE,
  errorText,
  titleLabel,
} from "@/features/hrms/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateHrChecklistItemMutation,
  useCreateHrContractMutation,
  useCreateHrDocumentMutation,
  useDeleteHrChecklistItemMutation,
  useDeleteHrDocumentMutation,
  useDeleteHrEmployeeMutation,
  useGetHrDepartmentsQuery,
  useGetHrDesignationsQuery,
  useGetHrEmployeeQuery,
  useGetHrEmployeesQuery,
  useUpdateHrChecklistItemMutation,
  useUpdateHrContractMutation,
  useUpdateHrDocumentMutation,
  useUpdateHrEmployeeMutation,
  useUpdateHrEmployeeStatusMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { HrEmployeeStatus } from "@/types/hrms";

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

function DetailItem({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 break-words text-sm text-ink">{value || "—"}</dd>
    </div>
  );
}

function emptyDocForm() {
  return { name: "", category: "ID_PROOF", fileName: "", fileUrl: "", expiresAt: "", note: "" };
}

function emptyContractForm() {
  return {
    title: "",
    type: "PERMANENT",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    salary: "",
    currency: "GBP",
    probationEndDate: "",
    attachmentUrl: "",
    notes: "",
  };
}

export default function HrmsEmployeeDetailPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const router = useRouter();
  const dispatch = useAppDispatch();
  const currentUser = useCurrentUser();
  const me = currentUser.me;
  const allowed = can(me, "hrms.employees.view");
  const canManage = can(me, "hrms.employees.manage");

  const [tab, setTab] = useState("profile");
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<EmployeeFormValues>(emptyEmployeeForm);
  const [saving, setSaving] = useState(false);

  const [statusOpen, setStatusOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<HrEmployeeStatus | "">("");
  const [exitDate, setExitDate] = useState("");
  const [exitReason, setExitReason] = useState("");

  const [docOpen, setDocOpen] = useState(false);
  const [docForm, setDocForm] = useState(emptyDocForm);
  const [contractOpen, setContractOpen] = useState(false);
  const [contractForm, setContractForm] = useState(emptyContractForm);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [checklistForm, setChecklistForm] = useState({
    kind: "ONBOARDING" as "ONBOARDING" | "OFFBOARDING",
    title: "",
    dueDate: "",
  });
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirming, setConfirming] = useState(false);

  const {
    data: employee,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetHrEmployeeQuery(id, {
    skip: !id || !allowed,
  });
  const { data: departments = [] } = useGetHrDepartmentsQuery(undefined, { skip: !allowed });
  const { data: designations = [] } = useGetHrDesignationsQuery(undefined, { skip: !allowed });
  const { data: employees = [] } = useGetHrEmployeesQuery(undefined, { skip: !allowed });

  const [updateEmployee] = useUpdateHrEmployeeMutation();
  const [updateStatus] = useUpdateHrEmployeeStatusMutation();
  const [deleteEmployee] = useDeleteHrEmployeeMutation();
  const [createDocument] = useCreateHrDocumentMutation();
  const [updateDocument] = useUpdateHrDocumentMutation();
  const [deleteDocument] = useDeleteHrDocumentMutation();
  const [createContract] = useCreateHrContractMutation();
  const [updateContract] = useUpdateHrContractMutation();
  const [createChecklist] = useCreateHrChecklistItemMutation();
  const [updateChecklist] = useUpdateHrChecklistItemMutation();
  const [deleteChecklist] = useDeleteHrChecklistItemMutation();

  if (!allowed) {
    return (
      <AccessDenied
        title="Employee record is not available"
        description="Your role does not include HRMS employee records."
      />
    );
  }

  function notify(tone: "success" | "error", title: string, description?: string) {
    dispatch(pushToast({ tone, title, description }));
  }

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Link
          href="/workspace/hrms/employees"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Back to people
        </Link>
        <p className="py-10 text-center text-sm text-muted">Loading employee…</p>
      </div>
    );
  }

  if (isError || !employee) {
    return (
      <div className="space-y-5">
        <Link
          href="/workspace/hrms/employees"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Back to people
        </Link>
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-ink">Could not load this employee</p>
            <p className="text-xs text-muted">{errorText(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isSelf = employee.userId === me.id;
  const canEditRecord = canManage || isSelf;
  const onboarding = employee.checklistItems.filter((item) => item.kind === "ONBOARDING");
  const offboarding = employee.checklistItems.filter((item) => item.kind === "OFFBOARDING");

  function openEdit() {
    if (!employee) return;
    setEditForm(employeeToForm(employee));
    setEditOpen(true);
  }

  async function saveEdit() {
    if (!employee) return;
    setSaving(true);
    try {
      await updateEmployee({
        id: employee.id,
        data: employeeFormPayload(editForm, "update"),
      }).unwrap();
      setEditOpen(false);
      notify("success", "Profile updated", `${editForm.firstName} ${editForm.lastName}`);
    } catch (err) {
      notify("error", "Could not update profile", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function saveStatus() {
    if (!employee || !nextStatus) return;
    setSaving(true);
    try {
      await updateStatus({
        id: employee.id,
        status: nextStatus,
        ...(nextStatus === "EXITED"
          ? { exitDate: exitDate || undefined, exitReason: exitReason || undefined }
          : {}),
      }).unwrap();
      setStatusOpen(false);
      notify("success", "Status updated", `Now ${EMPLOYEE_STATUS_LABEL[nextStatus]}`);
    } catch (err) {
      notify("error", "Could not change status", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitDocument() {
    if (!employee) return;
    if (!docForm.name.trim() || !docForm.fileName.trim() || !docForm.fileUrl.trim()) {
      notify("error", "Missing fields", "Name, file name and file URL are required.");
      return;
    }
    setSaving(true);
    try {
      await createDocument({
        employeeId: employee.id,
        data: {
          name: docForm.name.trim(),
          category: docForm.category as (typeof DOCUMENT_CATEGORIES)[number],
          fileName: docForm.fileName.trim(),
          fileUrl: docForm.fileUrl.trim(),
          expiresAt: docForm.expiresAt || null,
          note: docForm.note.trim() || null,
        },
      }).unwrap();
      setDocOpen(false);
      setDocForm(emptyDocForm());
      notify("success", "Document uploaded");
    } catch (err) {
      notify("error", "Could not add document", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function setDocStatus(docId: string, status: "PENDING" | "VERIFIED" | "REJECTED") {
    if (!employee) return;
    try {
      await updateDocument({ employeeId: employee.id, docId, data: { status } }).unwrap();
      notify("success", "Document updated", `Marked ${titleLabel(status)}`);
    } catch (err) {
      notify("error", "Could not update document", errorText(err));
    }
  }

  async function submitContract() {
    if (!employee) return;
    if (!contractForm.title.trim() || !contractForm.startDate || !contractForm.salary) {
      notify("error", "Missing fields", "Title, start date and salary are required.");
      return;
    }
    setSaving(true);
    try {
      await createContract({
        employeeId: employee.id,
        data: {
          title: contractForm.title.trim(),
          type: contractForm.type,
          startDate: contractForm.startDate,
          endDate: contractForm.endDate || null,
          salary: Number(contractForm.salary),
          currency: contractForm.currency.trim().toUpperCase() || "GBP",
          probationEndDate: contractForm.probationEndDate || null,
          attachmentUrl: contractForm.attachmentUrl.trim() || null,
          notes: contractForm.notes.trim() || null,
        },
      }).unwrap();
      setContractOpen(false);
      setContractForm(emptyContractForm());
      notify("success", "Contract created");
    } catch (err) {
      notify("error", "Could not create contract", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitChecklist() {
    if (!employee) return;
    if (!checklistForm.title.trim()) {
      notify("error", "Title required", "Add a checklist item title.");
      return;
    }
    setSaving(true);
    try {
      await createChecklist({
        employeeId: employee.id,
        data: {
          kind: checklistForm.kind,
          title: checklistForm.title.trim(),
          dueDate: checklistForm.dueDate || null,
        },
      }).unwrap();
      setChecklistOpen(false);
      setChecklistForm({ kind: "ONBOARDING", title: "", dueDate: "" });
      notify("success", "Checklist item added");
    } catch (err) {
      notify("error", "Could not add checklist item", errorText(err));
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

  const selectableStatuses = employee.allowedTransitions;

  return (
    <div className="space-y-5">
      <Link
        href="/workspace/hrms/employees"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" /> Back to people
      </Link>

      <PageHeader
        title={`${employee.firstName} ${employee.lastName}`}
        eyebrow={`${employee.employeeCode} · ${employee.designationTitle ?? "No designation"}`}
        description={`${employee.workEmail} · ${employee.location} · Joined ${formatDate(employee.joinDate)}`}
        actions={
          <>
            <Badge tone={EMPLOYEE_STATUS_TONE[employee.status]} dot>
              {EMPLOYEE_STATUS_LABEL[employee.status]}
            </Badge>
            {canManage ? (
              <>
                <Button
                  variant="outline"
                  onClick={openEdit}
                  icon={<UserPen className="size-4" aria-hidden="true" />}
                >
                  Edit profile
                </Button>
                {selectableStatuses.length > 0 ? (
                  <Button
                    onClick={() => {
                      setNextStatus(selectableStatuses[0]);
                      setExitDate("");
                      setExitReason("");
                      setStatusOpen(true);
                    }}
                  >
                    Change status
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  className="text-danger-700"
                  onClick={() =>
                    setConfirmState({
                      title: `Delete ${employee.firstName} ${employee.lastName}?`,
                      description:
                        "The employee is soft-deleted and marked EXITED. Historical records stay for audit.",
                      confirmLabel: "Delete employee",
                      run: async () => {
                        try {
                          await deleteEmployee(employee.id).unwrap();
                          notify("success", "Employee deleted");
                          router.push("/workspace/hrms/employees");
                        } catch (err) {
                          notify("error", "Could not delete employee", errorText(err));
                        }
                      },
                    })
                  }
                  icon={<Trash2 className="size-4" aria-hidden="true" />}
                >
                  Delete
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {employee.sensitiveMasked ? (
        <p className="rounded-xl border border-warning-100 bg-warning-50 px-4 py-2.5 text-xs text-warning-800">
          Bank, tax and identity fields are masked for your role.
        </p>
      ) : null}

      <Tabs
        ariaLabel="Employee sections"
        items={[
          { id: "profile", label: "Profile" },
          { id: "documents", label: "Documents", count: employee.documents.length },
          { id: "contracts", label: "Contracts", count: employee.contracts.length },
          { id: "checklist", label: "Checklist", count: employee.checklistItems.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "profile" ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Employment</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 pt-0 sm:grid-cols-2 lg:grid-cols-3">
                <DetailItem label="Employee code" value={employee.employeeCode} />
                <DetailItem label="Work email" value={employee.workEmail} />
                <DetailItem label="Department" value={employee.departmentName} />
                <DetailItem label="Designation" value={employee.designationTitle} />
                <DetailItem label="Reporting manager" value={employee.managerName} />
                <DetailItem label="Location" value={employee.location} />
                <DetailItem label="Employment type" value={titleLabel(employee.employmentType)} />
                <DetailItem label="Join date" value={formatDate(employee.joinDate)} />
                <DetailItem
                  label="Probation end"
                  value={employee.probationEndDate ? formatDate(employee.probationEndDate) : null}
                />
                <DetailItem
                  label="Confirmation"
                  value={employee.confirmationDate ? formatDate(employee.confirmationDate) : null}
                />
                <DetailItem
                  label="Exit date"
                  value={employee.exitDate ? formatDate(employee.exitDate) : null}
                />
                <DetailItem label="Exit reason" value={employee.exitReason} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Contact &amp; personal</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 pt-0 sm:grid-cols-2 lg:grid-cols-3">
                <DetailItem label="Personal email" value={employee.personalEmail} />
                <DetailItem label="Phone" value={employee.phone} />
                <DetailItem label="Alternate phone" value={employee.altPhone} />
                <DetailItem
                  label="Date of birth"
                  value={employee.dateOfBirth ? formatDate(employee.dateOfBirth) : null}
                />
                <DetailItem
                  label="Gender"
                  value={employee.gender ? titleLabel(employee.gender) : null}
                />
                <DetailItem label="Marital status" value={employee.maritalStatus} />
                <DetailItem label="Blood group" value={employee.bloodGroup} />
                <DetailItem
                  label="Address"
                  value={
                    [
                      employee.addressLine1,
                      employee.addressLine2,
                      employee.city,
                      employee.state,
                      employee.postalCode,
                      employee.country,
                    ]
                      .filter(Boolean)
                      .join(", ") || null
                  }
                />
                <DetailItem label="Emergency contact" value={employee.emergencyContactName} />
                <DetailItem label="Relationship" value={employee.emergencyRelation} />
                <DetailItem label="Emergency phone" value={employee.emergencyContactPhone} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Bank, tax &amp; identity</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 pt-0 sm:grid-cols-2 lg:grid-cols-3">
                <DetailItem label="Bank name" value={employee.bankName} />
                <DetailItem label="Account number" value={employee.bankAccountNumber} />
                <DetailItem label="IFSC / routing" value={employee.bankIfsc} />
                <DetailItem label="Tax ID" value={employee.taxId} />
                <DetailItem label="National ID" value={employee.nationalId} />
                <DetailItem label="Notes" value={employee.notes} />
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Lifecycle</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-0 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Current status</span>
                  <Badge tone={EMPLOYEE_STATUS_TONE[employee.status]}>
                    {EMPLOYEE_STATUS_LABEL[employee.status]}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Documents</span>
                  <span className="font-semibold text-ink">{employee.documents.length}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Contracts</span>
                  <span className="font-semibold text-ink">{employee.contracts.length}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Checklist items</span>
                  <span className="font-semibold text-ink">{employee.checklistItems.length}</span>
                </div>
                <p className="pt-1 text-xs text-muted">
                  Updated {formatDateTime(employee.updatedAt)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Direct reports</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                {employee.reports.length === 0 ? (
                  <p className="text-sm text-muted">No direct reports.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {employee.reports.map((report) => (
                      <li
                        key={report.id}
                        className="flex items-center justify-between gap-2 py-2.5"
                      >
                        <Link
                          href={`/workspace/hrms/employees/${report.id}`}
                          className="truncate text-sm font-medium text-brand-700 hover:text-brand-800"
                        >
                          {report.firstName} {report.lastName}
                        </Link>
                        <Badge tone={EMPLOYEE_STATUS_TONE[report.status]}>
                          {EMPLOYEE_STATUS_LABEL[report.status]}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "documents" ? (
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Documents</CardTitle>
            {canEditRecord ? (
              <Button
                size="sm"
                onClick={() => {
                  setDocForm(emptyDocForm());
                  setDocOpen(true);
                }}
                icon={<Plus className="size-4" aria-hidden="true" />}
              >
                Add document
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="pt-0">
            {employee.documents.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">No documents uploaded yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {employee.documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText className="size-4 text-brand-600" aria-hidden="true" />
                        <p className="text-sm font-medium text-ink">{doc.name}</p>
                        <Badge tone={DOCUMENT_STATUS_TONE[doc.status]}>
                          {titleLabel(doc.status)}
                        </Badge>
                        <Badge tone="neutral">v{doc.version}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {titleLabel(doc.category)} ·{" "}
                        <a
                          href={doc.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-brand-700 hover:underline"
                        >
                          {doc.fileName}
                        </a>
                        {doc.expiresAt ? ` · Expires ${formatDate(doc.expiresAt)}` : ""}
                      </p>
                      {doc.note ? <p className="mt-1 text-xs text-muted">{doc.note}</p> : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {canManage && doc.status !== "VERIFIED" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setDocStatus(doc.id, "VERIFIED")}
                        >
                          Verify
                        </Button>
                      ) : null}
                      {canManage && doc.status !== "REJECTED" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setDocStatus(doc.id, "REJECTED")}
                        >
                          Reject
                        </Button>
                      ) : null}
                      {canManage ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger-700"
                          icon={<Trash2 className="size-3.5" aria-hidden="true" />}
                          onClick={() =>
                            setConfirmState({
                              title: `Delete "${doc.name}"?`,
                              description: "The document record is removed permanently.",
                              confirmLabel: "Delete document",
                              run: async () => {
                                try {
                                  await deleteDocument({
                                    employeeId: employee.id,
                                    docId: doc.id,
                                  }).unwrap();
                                  notify("success", "Document deleted");
                                } catch (err) {
                                  notify("error", "Could not delete document", errorText(err));
                                }
                              },
                            })
                          }
                        >
                          Delete
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "contracts" ? (
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Contracts</CardTitle>
            {canManage ? (
              <Button
                size="sm"
                onClick={() => {
                  setContractForm(emptyContractForm());
                  setContractOpen(true);
                }}
                icon={<Plus className="size-4" aria-hidden="true" />}
              >
                Add contract
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="pt-0">
            {employee.contracts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">No contracts recorded yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {employee.contracts.map((contract) => (
                  <li
                    key={contract.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Briefcase className="size-4 text-brand-600" aria-hidden="true" />
                        <p className="text-sm font-medium text-ink">{contract.title}</p>
                        <Badge tone={CONTRACT_STATUS_TONE[contract.status]}>
                          {titleLabel(contract.status)}
                        </Badge>
                        <Badge tone="neutral">{titleLabel(contract.type)}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {formatDate(contract.startDate)} →{" "}
                        {contract.endDate ? formatDate(contract.endDate) : "Open ended"} ·{" "}
                        {contract.currency} {contract.salary.toLocaleString()}
                        {contract.probationEndDate
                          ? ` · Probation ends ${formatDate(contract.probationEndDate)}`
                          : ""}
                      </p>
                      {contract.notes ? (
                        <p className="mt-1 text-xs text-muted">{contract.notes}</p>
                      ) : null}
                    </div>
                    {canManage ? (
                      <div className="w-full shrink-0 sm:w-40">
                        <Select
                          aria-label={`Contract status for ${contract.title}`}
                          value={contract.status}
                          options={["DRAFT", "ACTIVE", "EXPIRED", "TERMINATED", "RENEWED"].map(
                            (status) => ({
                              value: status,
                              label: titleLabel(status),
                            }),
                          )}
                          onChange={async (event) => {
                            try {
                              await updateContract({
                                employeeId: employee.id,
                                contractId: contract.id,
                                data: { status: event.target.value },
                              }).unwrap();
                              notify("success", "Contract updated", titleLabel(event.target.value));
                            } catch (err) {
                              notify("error", "Could not update contract", errorText(err));
                            }
                          }}
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "checklist" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[
            { kind: "ONBOARDING" as const, title: "Onboarding", items: onboarding },
            { kind: "OFFBOARDING" as const, title: "Offboarding", items: offboarding },
          ].map((group) => (
            <Card key={group.kind}>
              <CardHeader className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays className="size-4 text-brand-600" aria-hidden="true" />
                  {group.title}
                </CardTitle>
                {canManage ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setChecklistForm({ kind: group.kind, title: "", dueDate: "" });
                      setChecklistOpen(true);
                    }}
                    icon={<Plus className="size-3.5" aria-hidden="true" />}
                  >
                    Add item
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className="pt-0">
                {group.items.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted">
                    No {group.title.toLowerCase()} items.
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {group.items.map((item) => (
                      <li key={item.id} className="flex items-start gap-3 py-3">
                        <Checkbox
                          aria-label={`Mark ${item.title} ${item.done ? "not done" : "done"}`}
                          checked={item.done}
                          disabled={!canEditRecord}
                          onChange={async (event) => {
                            try {
                              await updateChecklist({
                                employeeId: employee.id,
                                itemId: item.id,
                                data: { done: event.target.checked },
                              }).unwrap();
                            } catch (err) {
                              notify("error", "Could not update checklist", errorText(err));
                            }
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={
                              item.done
                                ? "text-sm text-muted line-through"
                                : "text-sm font-medium text-ink"
                            }
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {item.done ? (
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="size-3" aria-hidden="true" />
                                Completed {item.completedAt ? formatDate(item.completedAt) : ""}
                              </span>
                            ) : item.dueDate ? (
                              `Due ${formatDate(item.dueDate)}`
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <Circle className="size-3" aria-hidden="true" /> Pending
                              </span>
                            )}
                          </p>
                        </div>
                        {canManage ? (
                          <button
                            type="button"
                            aria-label={`Delete checklist item ${item.title}`}
                            className="rounded-lg p-1.5 text-muted hover:bg-danger-50 hover:text-danger-700"
                            onClick={() =>
                              setConfirmState({
                                title: `Delete "${item.title}"?`,
                                description: "The checklist item is removed from this employee.",
                                confirmLabel: "Delete item",
                                run: async () => {
                                  try {
                                    await deleteChecklist({
                                      employeeId: employee.id,
                                      itemId: item.id,
                                    }).unwrap();
                                    notify("success", "Checklist item deleted");
                                  } catch (err) {
                                    notify("error", "Could not delete item", errorText(err));
                                  }
                                },
                              })
                            }
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {/* Edit profile modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit employee profile"
        description="Update personal, contact and employment details."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={saveEdit}>
              Save changes
            </Button>
          </>
        }
      >
        <EmployeeFormFields
          mode="update"
          values={editForm}
          onChange={(patch) => setEditForm((current) => ({ ...current, ...patch }))}
          departments={departments}
          designations={designations}
          employees={employees}
          selfId={employee.id}
        />
      </Modal>

      {/* Status modal */}
      <Modal
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        title="Change employment status"
        description="Status changes follow the employee lifecycle state machine."
        footer={
          <>
            <Button variant="outline" onClick={() => setStatusOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={saveStatus} disabled={!nextStatus}>
              Update status
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="New status"
            value={nextStatus}
            options={selectableStatuses.map((status) => ({
              value: status,
              label: EMPLOYEE_STATUS_LABEL[status],
            }))}
            onChange={(event) => setNextStatus(event.target.value as HrEmployeeStatus)}
          />
          {nextStatus === "EXITED" ? (
            <>
              <Input
                label="Exit date"
                type="date"
                value={exitDate}
                onChange={(event) => setExitDate(event.target.value)}
              />
              <Textarea
                label="Exit reason"
                rows={2}
                value={exitReason}
                onChange={(event) => setExitReason(event.target.value)}
              />
            </>
          ) : null}
          <p className="text-xs text-muted">
            Allowed from {EMPLOYEE_STATUS_LABEL[employee.status]}:{" "}
            {selectableStatuses.map((status) => EMPLOYEE_STATUS_LABEL[status]).join(", ")}.
          </p>
        </div>
      </Modal>

      {/* Document modal */}
      <Modal
        open={docOpen}
        onClose={() => setDocOpen(false)}
        title="Add document"
        description="Link a document URL with category and optional expiry date."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setDocOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitDocument}>
              Save document
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Document name"
            required
            value={docForm.name}
            onChange={(event) => setDocForm({ ...docForm, name: event.target.value })}
            placeholder="Passport copy"
          />
          <Select
            label="Category"
            value={docForm.category}
            options={DOCUMENT_CATEGORIES.map((category) => ({
              value: category,
              label: titleLabel(category),
            }))}
            onChange={(event) => setDocForm({ ...docForm, category: event.target.value })}
          />
          <Input
            label="File name"
            required
            value={docForm.fileName}
            onChange={(event) => setDocForm({ ...docForm, fileName: event.target.value })}
            placeholder="passport.pdf"
          />
          <Input
            label="File URL"
            required
            value={docForm.fileUrl}
            onChange={(event) => setDocForm({ ...docForm, fileUrl: event.target.value })}
            placeholder="https://…"
          />
          <Input
            label="Expires on"
            type="date"
            value={docForm.expiresAt}
            onChange={(event) => setDocForm({ ...docForm, expiresAt: event.target.value })}
          />
          <Input
            label="Note"
            value={docForm.note}
            onChange={(event) => setDocForm({ ...docForm, note: event.target.value })}
          />
        </div>
      </Modal>

      {/* Contract modal */}
      <Modal
        open={contractOpen}
        onClose={() => setContractOpen(false)}
        title="Add contract"
        description="Overlapping active contracts are rejected by the API."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setContractOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitContract}>
              Save contract
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Title"
            required
            value={contractForm.title}
            onChange={(event) => setContractForm({ ...contractForm, title: event.target.value })}
            placeholder="Permanent employment contract"
          />
          <Select
            label="Type"
            value={contractForm.type}
            options={CONTRACT_TYPES.map((type) => ({ value: type, label: titleLabel(type) }))}
            onChange={(event) => setContractForm({ ...contractForm, type: event.target.value })}
          />
          <Input
            label="Start date"
            type="date"
            required
            value={contractForm.startDate}
            onChange={(event) =>
              setContractForm({ ...contractForm, startDate: event.target.value })
            }
          />
          <Input
            label="End date"
            type="date"
            value={contractForm.endDate}
            onChange={(event) => setContractForm({ ...contractForm, endDate: event.target.value })}
          />
          <Input
            label="Salary"
            type="number"
            required
            min="0"
            value={contractForm.salary}
            onChange={(event) => setContractForm({ ...contractForm, salary: event.target.value })}
          />
          <Input
            label="Currency"
            value={contractForm.currency}
            maxLength={3}
            onChange={(event) => setContractForm({ ...contractForm, currency: event.target.value })}
          />
          <Input
            label="Probation end date"
            type="date"
            value={contractForm.probationEndDate}
            onChange={(event) =>
              setContractForm({ ...contractForm, probationEndDate: event.target.value })
            }
          />
          <Input
            label="Attachment URL"
            value={contractForm.attachmentUrl}
            onChange={(event) =>
              setContractForm({ ...contractForm, attachmentUrl: event.target.value })
            }
            placeholder="https://…"
          />
          <div className="sm:col-span-2">
            <Textarea
              label="Notes"
              rows={2}
              value={contractForm.notes}
              onChange={(event) => setContractForm({ ...contractForm, notes: event.target.value })}
            />
          </div>
        </div>
      </Modal>

      {/* Checklist modal */}
      <Modal
        open={checklistOpen}
        onClose={() => setChecklistOpen(false)}
        title="Add checklist item"
        description="Onboarding and offboarding steps for this employee."
        footer={
          <>
            <Button variant="outline" onClick={() => setChecklistOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitChecklist}>
              Add item
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Checklist"
            value={checklistForm.kind}
            options={[
              { value: "ONBOARDING", label: "Onboarding" },
              { value: "OFFBOARDING", label: "Offboarding" },
            ]}
            onChange={(event) =>
              setChecklistForm({
                ...checklistForm,
                kind: event.target.value as "ONBOARDING" | "OFFBOARDING",
              })
            }
          />
          <Input
            label="Title"
            required
            value={checklistForm.title}
            onChange={(event) => setChecklistForm({ ...checklistForm, title: event.target.value })}
            placeholder="Collect signed policy acknowledgement"
          />
          <Input
            label="Due date"
            type="date"
            value={checklistForm.dueDate}
            onChange={(event) =>
              setChecklistForm({ ...checklistForm, dueDate: event.target.value })
            }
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
