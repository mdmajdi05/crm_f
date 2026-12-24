"use client";

import { Download, FileSpreadsheet, Plus, Settings2, Trash2 } from "lucide-react";
import { useState } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { errorText, todayIso } from "@/features/hrms/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateHrExportTemplateMutation,
  useCreateHrPayrollExportMutation,
  useDeleteHrExportTemplateMutation,
  useGetHrDepartmentsQuery,
  useGetHrExportTemplatesQuery,
  useGetHrPayrollExportsQuery,
  useUpdateHrExportTemplateMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import {
  type HrExportFormat,
  type HrExportTemplate,
  type HrPayrollExport,
  PAYROLL_COLUMN_LABELS,
} from "@/types/hrms";

type PayrollTab = "exports" | "templates";

const PAYROLL_COLUMNS = Object.keys(PAYROLL_COLUMN_LABELS);

const DEFAULT_PAYROLL_COLUMNS = [
  "employeeCode",
  "fullName",
  "department",
  "designation",
  "status",
  "baseSalary",
  "currency",
  "leaveAvailable",
  "daysPresent",
  "daysAbsent",
  "daysOnLeave",
  "totalHours",
  "overtimeHours",
];

function monthStartIso(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function emptyExportForm() {
  return {
    templateId: "",
    format: "CSV" as HrExportFormat,
    periodStart: monthStartIso(),
    periodEnd: todayIso(),
    departmentId: "",
    status: "",
    columns: DEFAULT_PAYROLL_COLUMNS.slice(),
  };
}

function emptyTemplateForm() {
  return {
    id: "",
    name: "",
    format: "CSV" as HrExportFormat,
    columns: DEFAULT_PAYROLL_COLUMNS.slice(),
  };
}

function templateToForm(template: HrExportTemplate) {
  return {
    id: template.id,
    name: template.name,
    format: template.format,
    columns: [...template.columns],
  };
}

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

function ColumnPicker({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (columns: string[]) => void;
}) {
  function setSelected(next: string[]) {
    onChange(PAYROLL_COLUMNS.filter((key) => next.includes(key)));
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-muted">Export columns</p>
        <div className="flex gap-3">
          <button
            type="button"
            className="text-xs font-semibold text-brand-700 hover:underline"
            onClick={() => onChange(DEFAULT_PAYROLL_COLUMNS.slice())}
          >
            Reset to default
          </button>
          <button
            type="button"
            className="text-xs font-semibold text-brand-700 hover:underline"
            onClick={() => setSelected([...PAYROLL_COLUMNS])}
          >
            Select all
          </button>
        </div>
      </div>
      <div className="grid max-h-64 gap-2 overflow-y-auto rounded-xl border border-line bg-subtle p-3 sm:grid-cols-2 lg:grid-cols-3">
        {PAYROLL_COLUMNS.map((key) => (
          <Checkbox
            key={key}
            label={PAYROLL_COLUMN_LABELS[key] ?? key}
            checked={selected.includes(key)}
            onChange={(event) =>
              setSelected(
                event.target.checked
                  ? [...selected, key]
                  : selected.filter((column) => column !== key),
              )
            }
          />
        ))}
      </div>
      <p className="text-[11px] text-muted">
        {selected.length} column(s) selected. Columns are written in the canonical payroll order.
      </p>
    </div>
  );
}

export default function HrmsPayrollPage() {
  const currentUser = useCurrentUser();
  const me = currentUser.me;
  const dispatch = useAppDispatch();
  const allowed = can(me, "hrms.payroll.view");
  const canManage = can(me, "hrms.payroll.manage");

  const [tab, setTab] = useState<PayrollTab>("exports");
  const [formatFilter, setFormatFilter] = useState<"ALL" | HrExportFormat>("ALL");
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirming, setConfirming] = useState(false);

  const [exportOpen, setExportOpen] = useState(false);
  const [exportForm, setExportForm] = useState(emptyExportForm);

  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState(emptyTemplateForm);

  const { data: departments = [] } = useGetHrDepartmentsQuery(undefined, { skip: !allowed });

  const {
    data: exports = [],
    isLoading: loadingExports,
    isError: exportsError,
    refetch: refetchExports,
  } = useGetHrPayrollExportsQuery(
    { format: formatFilter === "ALL" ? undefined : formatFilter },
    { skip: !allowed || tab !== "exports" },
  );

  const {
    data: templates = [],
    isLoading: loadingTemplates,
    isError: templatesError,
  } = useGetHrExportTemplatesQuery(
    { includeInactive: true },
    { skip: !allowed || tab !== "templates" },
  );

  const [createExport] = useCreateHrPayrollExportMutation();
  const [createTemplate] = useCreateHrExportTemplateMutation();
  const [updateTemplate] = useUpdateHrExportTemplateMutation();
  const [deleteTemplate] = useDeleteHrExportTemplateMutation();

  if (!allowed) {
    return (
      <AccessDenied
        title="Payroll exports are not available"
        description="Payroll exports and templates are restricted to HR admins."
      />
    );
  }

  function notify(tone: "success" | "error", title: string, description?: string) {
    dispatch(pushToast({ tone, title, description }));
  }

  function openCreateExport() {
    setExportForm(emptyExportForm());
    setExportOpen(true);
  }

  function selectTemplate(templateId: string) {
    const template = templates.find((item) => item.id === templateId);
    setExportForm((current) => ({
      ...current,
      templateId,
      ...(template
        ? {
            format: template.format,
            columns: PAYROLL_COLUMNS.filter((key) => template.columns.includes(key)),
          }
        : {}),
    }));
  }

  async function submitExport() {
    if (!exportForm.periodStart || !exportForm.periodEnd) {
      notify("error", "Missing period", "Period start and period end are required.");
      return;
    }
    if (exportForm.periodEnd < exportForm.periodStart) {
      notify("error", "Invalid period", "Period end must be on or after period start.");
      return;
    }
    if (exportForm.columns.length === 0) {
      notify("error", "No columns selected", "Choose at least one export column.");
      return;
    }
    setSaving(true);
    try {
      const created = await createExport({
        format: exportForm.format,
        templateId: exportForm.templateId || null,
        periodStart: exportForm.periodStart,
        periodEnd: exportForm.periodEnd,
        columns: exportForm.columns,
        departmentId: exportForm.departmentId || null,
        status: (exportForm.status || null) as
          | "ACTIVE"
          | "PROBATION"
          | "CONFIRMED"
          | "ON_LEAVE"
          | null,
      }).unwrap();
      setExportOpen(false);
      setTab("exports");
      notify(
        "success",
        "Payroll export generated",
        `${created.fileName} · ${created.rowCount} row(s) · ${created.format}`,
      );
    } catch (err) {
      notify("error", "Could not generate export", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitTemplate() {
    if (!templateForm.name.trim()) {
      notify("error", "Missing name", "Template name is required.");
      return;
    }
    if (templateForm.columns.length === 0) {
      notify("error", "No columns selected", "Choose at least one export column.");
      return;
    }
    setSaving(true);
    try {
      if (templateForm.id) {
        await updateTemplate({
          id: templateForm.id,
          data: {
            name: templateForm.name.trim(),
            format: templateForm.format,
            columns: templateForm.columns,
          },
        }).unwrap();
        notify("success", "Template updated");
      } else {
        await createTemplate({
          name: templateForm.name.trim(),
          format: templateForm.format,
          columns: templateForm.columns,
        }).unwrap();
        notify("success", "Template created");
      }
      setTemplateOpen(false);
    } catch (err) {
      notify("error", "Could not save template", errorText(err));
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

  function downloadExport(row: HrPayrollExport) {
    const link = document.createElement("a");
    link.href = `/api/v1/hrms/payroll/exports/${row.id}/download`;
    link.download = row.fileName;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  const exportColumns: Column<HrPayrollExport>[] = [
    {
      key: "file",
      header: "Export",
      cell: (row) => (
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <FileSpreadsheet className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">{row.fileName}</p>
            <p className="text-xs text-muted">{row.columns.length} column(s)</p>
          </div>
        </div>
      ),
    },
    {
      key: "format",
      header: "Format",
      cell: (row) => <Badge tone={row.format === "XLSX" ? "info" : "neutral"}>{row.format}</Badge>,
    },
    {
      key: "period",
      header: "Period",
      cell: (row) => (
        <span className="whitespace-nowrap text-xs font-medium text-ink">
          {formatDate(row.periodStart)} → {formatDate(row.periodEnd)}
        </span>
      ),
    },
    {
      key: "rows",
      header: "Rows",
      cell: (row) => <span className="text-sm text-ink">{row.rowCount}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <Badge tone={row.status === "COMPLETED" ? "success" : "danger"} dot>
          {row.status === "COMPLETED" ? "Completed" : "Failed"}
        </Badge>
      ),
    },
    {
      key: "created",
      header: "Created",
      cell: (row) => (
        <span className="whitespace-nowrap text-xs text-muted">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (row) => (
        <Button
          size="sm"
          variant="outline"
          icon={<Download className="size-3.5" aria-hidden="true" />}
          onClick={() => downloadExport(row)}
        >
          Download
        </Button>
      ),
    },
  ];

  const templateColumns: Column<HrExportTemplate>[] = [
    {
      key: "name",
      header: "Template",
      cell: (template) => <span className="text-sm font-medium text-ink">{template.name}</span>,
    },
    {
      key: "format",
      header: "Format",
      cell: (template) => (
        <Badge tone={template.format === "XLSX" ? "info" : "neutral"}>{template.format}</Badge>
      ),
    },
    {
      key: "columns",
      header: "Columns",
      cell: (template) => (
        <div className="max-w-[320px]">
          <p className="truncate text-xs text-ink" title={template.columns.join(", ")}>
            {template.columns.map((column) => PAYROLL_COLUMN_LABELS[column] ?? column).join(", ")}
          </p>
          <p className="text-[11px] text-muted">{template.columns.length} column(s)</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (template) => (
        <Badge tone={template.isActive ? "success" : "neutral"} dot>
          {template.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
  ];
  if (canManage) {
    templateColumns.push({
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (template) => (
        <div className="flex flex-wrap justify-end gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setTemplateForm(templateToForm(template));
              setTemplateOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                await updateTemplate({
                  id: template.id,
                  data: { isActive: !template.isActive },
                }).unwrap();
                notify(
                  "success",
                  template.isActive ? "Template deactivated" : "Template reactivated",
                );
              } catch (err) {
                notify("error", "Could not update template", errorText(err));
              }
            }}
          >
            {template.isActive ? "Deactivate" : "Reactivate"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-danger-700"
            aria-label={`Delete template ${template.name}`}
            icon={<Trash2 className="size-3.5" aria-hidden="true" />}
            onClick={() =>
              setConfirmState({
                title: `Delete template "${template.name}"?`,
                description:
                  "The template is removed permanently. Existing payroll exports are not affected.",
                confirmLabel: "Delete template",
                run: async () => {
                  try {
                    await deleteTemplate(template.id).unwrap();
                    notify("success", "Template deleted");
                  } catch (err) {
                    notify("error", "Could not delete template", errorText(err));
                  }
                },
              })
            }
          />
        </div>
      ),
    });
  }

  const activeTemplates = templates.filter((template) => template.isActive);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payroll exports"
        eyebrow="HRMS"
        description="Generate CSV or XLSX payroll-ready exports with configurable columns and reusable templates. Every export is audited."
        actions={
          canManage ? (
            tab === "exports" ? (
              <Button
                onClick={openCreateExport}
                icon={<Plus className="size-4" aria-hidden="true" />}
              >
                New export
              </Button>
            ) : (
              <Button
                onClick={() => {
                  setTemplateForm(emptyTemplateForm());
                  setTemplateOpen(true);
                }}
                icon={<Plus className="size-4" aria-hidden="true" />}
              >
                New template
              </Button>
            )
          ) : (
            <Badge tone="brand">Read only</Badge>
          )
        }
      />

      <Tabs
        ariaLabel="Payroll sections"
        items={[
          { id: "exports", label: "Exports" },
          { id: "templates", label: "Templates", count: templates.length },
        ]}
        value={tab}
        onChange={(value) => setTab(value as PayrollTab)}
      />

      {tab === "exports" ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 shadow-card sm:flex-row sm:items-center sm:justify-between">
            <Tabs
              ariaLabel="Filter exports by format"
              className="shadow-none"
              items={[
                { id: "ALL", label: "All formats" },
                { id: "CSV", label: "CSV" },
                { id: "XLSX", label: "XLSX" },
              ]}
              value={formatFilter}
              onChange={(value) => setFormatFilter(value as "ALL" | HrExportFormat)}
            />
            <p className="text-xs text-muted">{exports.length} export(s)</p>
          </div>
          {exportsError ? (
            <p className="flex flex-wrap items-center gap-2 rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
              Could not load payroll exports.
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => refetchExports()}
              >
                Retry
              </button>
            </p>
          ) : null}
          <DataTable
            columns={exportColumns}
            rows={exports}
            loading={loadingExports}
            getRowId={(row) => row.id}
            emptyIcon={FileSpreadsheet}
            emptyTitle="No payroll exports yet"
            emptyDescription="Generate an export for a pay period using a saved template or your chosen columns."
            emptyAction={
              canManage ? (
                <Button variant="outline" onClick={openCreateExport}>
                  Create an export
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {tab === "templates" ? (
        <div className="space-y-4">
          {templatesError ? (
            <p className="rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
              Could not load export templates.
            </p>
          ) : null}
          <DataTable
            columns={templateColumns}
            rows={templates}
            loading={loadingTemplates}
            getRowId={(row) => row.id}
            emptyIcon={Settings2}
            emptyTitle="No export templates"
            emptyDescription="Save reusable column sets and formats for recurring payroll exports."
            emptyAction={
              canManage ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setTemplateForm(emptyTemplateForm());
                    setTemplateOpen(true);
                  }}
                >
                  Create a template
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {/* Create export modal */}
      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="New payroll export"
        description="Exports include active, probation, confirmed and on-leave employees for the selected period."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setExportOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitExport}>
              Generate export
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Saved template"
              placeholder="No template — configure below"
              value={exportForm.templateId}
              options={activeTemplates.map((template) => ({
                value: template.id,
                label: `${template.name} (${template.format})`,
              }))}
              onChange={(event) => selectTemplate(event.target.value)}
            />
            <Select
              label="Format"
              value={exportForm.format}
              options={[
                { value: "CSV", label: "CSV" },
                { value: "XLSX", label: "XLSX" },
              ]}
              onChange={(event) =>
                setExportForm({ ...exportForm, format: event.target.value as HrExportFormat })
              }
            />
            <Input
              label="Period start"
              type="date"
              required
              value={exportForm.periodStart}
              onChange={(event) =>
                setExportForm({ ...exportForm, periodStart: event.target.value })
              }
            />
            <Input
              label="Period end"
              type="date"
              required
              value={exportForm.periodEnd}
              min={exportForm.periodStart}
              onChange={(event) => setExportForm({ ...exportForm, periodEnd: event.target.value })}
            />
            <Select
              label="Department"
              placeholder="All departments"
              value={exportForm.departmentId}
              options={departments
                .filter((department) => department.isActive)
                .map((department) => ({ value: department.id, label: department.name }))}
              onChange={(event) =>
                setExportForm({ ...exportForm, departmentId: event.target.value })
              }
            />
            <Select
              label="Employee status"
              placeholder="All active statuses"
              value={exportForm.status}
              options={[
                { value: "ACTIVE", label: "Active" },
                { value: "PROBATION", label: "Probation" },
                { value: "CONFIRMED", label: "Confirmed" },
                { value: "ON_LEAVE", label: "On leave" },
              ]}
              onChange={(event) => setExportForm({ ...exportForm, status: event.target.value })}
            />
          </div>
          <ColumnPicker
            selected={exportForm.columns}
            onChange={(columns) => setExportForm({ ...exportForm, columns })}
          />
        </div>
      </Modal>

      {/* Template modal */}
      <Modal
        open={templateOpen}
        onClose={() => setTemplateOpen(false)}
        title={templateForm.id ? "Edit export template" : "New export template"}
        description="Templates store the format, columns and default filters for recurring payroll exports."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setTemplateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitTemplate}>
              {templateForm.id ? "Save changes" : "Create template"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Template name"
              required
              value={templateForm.name}
              onChange={(event) => setTemplateForm({ ...templateForm, name: event.target.value })}
              placeholder="Monthly payroll — Finance"
            />
            <Select
              label="Format"
              value={templateForm.format}
              options={[
                { value: "CSV", label: "CSV" },
                { value: "XLSX", label: "XLSX" },
              ]}
              onChange={(event) =>
                setTemplateForm({
                  ...templateForm,
                  format: event.target.value as HrExportFormat,
                })
              }
            />
          </div>
          <ColumnPicker
            selected={templateForm.columns}
            onChange={(columns) => setTemplateForm({ ...templateForm, columns })}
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
