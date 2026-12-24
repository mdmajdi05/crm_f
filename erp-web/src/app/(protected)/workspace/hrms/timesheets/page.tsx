"use client";

import { CheckSquare, Eye, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  addDaysIso,
  currentMondayIso,
  errorText,
  TIMESHEET_STATUS_TONE,
  titleLabel,
} from "@/features/hrms/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { can, isHrmsAdmin } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateHrTimesheetMutation,
  useGetHrEmployeesQuery,
  useGetHrTimesheetsQuery,
  useUpdateHrTimesheetMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { HrTimesheet, HrTimesheetEntryInput, HrTimesheetStatus } from "@/types/hrms";

interface EntryRow {
  id: string;
  workDate: string;
  project: string;
  task: string;
  hours: string;
  overtimeHours: string;
  description: string;
}

interface ReviewState {
  timesheet: HrTimesheet;
  decision: "approve" | "reject";
  reviewNote: string;
}

let entrySeq = 0;

function nextEntryId(): string {
  entrySeq += 1;
  return `entry-${entrySeq}`;
}

function blankEntry(workDate: string): EntryRow {
  return {
    id: nextEntryId(),
    workDate,
    project: "",
    task: "",
    hours: "",
    overtimeHours: "",
    description: "",
  };
}

function entriesFromTimesheet(timesheet: HrTimesheet): EntryRow[] {
  if (timesheet.entries.length === 0) return [blankEntry(timesheet.weekStart.slice(0, 10))];
  return timesheet.entries.map((entry) => ({
    id: nextEntryId(),
    workDate: entry.workDate.slice(0, 10),
    project: entry.project ?? "",
    task: entry.task ?? "",
    hours: String(entry.hours),
    overtimeHours: entry.overtimeHours ? String(entry.overtimeHours) : "",
    description: entry.description ?? "",
  }));
}

function isMonday(value: string): boolean {
  if (!value) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.getUTCDay() === 1;
}

function validateEntries(entries: EntryRow[]): HrTimesheetEntryInput[] | null {
  if (entries.length === 0) return null;
  const payload: HrTimesheetEntryInput[] = [];
  for (const entry of entries) {
    const hours = Number(entry.hours);
    if (!entry.workDate || !entry.hours.trim() || !Number.isFinite(hours) || hours <= 0) {
      return null;
    }
    const overtimeRaw = entry.overtimeHours.trim();
    const overtime = overtimeRaw ? Number(overtimeRaw) : 0;
    if (!Number.isFinite(overtime) || overtime < 0 || overtime > hours) return null;
    payload.push({
      workDate: entry.workDate,
      project: entry.project.trim() || null,
      task: entry.task.trim() || null,
      hours,
      overtimeHours: overtime,
      description: entry.description.trim() || null,
    });
  }
  return payload;
}

function EntriesEditor({
  entries,
  onChange,
  weekStart,
}: {
  entries: EntryRow[];
  onChange: (entries: EntryRow[]) => void;
  weekStart: string;
}) {
  const weekEnd = weekStart ? addDaysIso(weekStart, 6) : undefined;

  function updateEntry(index: number, patch: Partial<EntryRow>) {
    onChange(entries.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-muted">Time entries</p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange([...entries, blankEntry(weekStart)])}
          icon={<Plus className="size-3.5" aria-hidden="true" />}
        >
          Add entry
        </Button>
      </div>
      {entries.map((entry, index) => (
        <div key={entry.id} className="space-y-3 rounded-xl border border-line bg-subtle p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink">Entry {index + 1}</p>
            <Button
              size="sm"
              variant="ghost"
              className="text-danger-700"
              disabled={entries.length <= 1}
              aria-label={`Remove entry ${index + 1}`}
              onClick={() => onChange(entries.filter((_, i) => i !== index))}
              icon={<Trash2 className="size-3.5" aria-hidden="true" />}
            >
              Remove
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Work date"
              type="date"
              required
              min={weekStart || undefined}
              max={weekEnd}
              value={entry.workDate}
              onChange={(event) => updateEntry(index, { workDate: event.target.value })}
            />
            <Input
              label="Hours"
              type="number"
              step="0.25"
              min="0.1"
              max="24"
              required
              value={entry.hours}
              onChange={(event) => updateEntry(index, { hours: event.target.value })}
            />
            <Input
              label="Overtime hours"
              type="number"
              step="0.25"
              min="0"
              max="24"
              value={entry.overtimeHours}
              onChange={(event) => updateEntry(index, { overtimeHours: event.target.value })}
            />
            <Input
              label="Project"
              value={entry.project}
              onChange={(event) => updateEntry(index, { project: event.target.value })}
              placeholder="Optional"
            />
            <Input
              label="Task"
              value={entry.task}
              onChange={(event) => updateEntry(index, { task: event.target.value })}
              placeholder="Optional"
            />
            <div className="sm:col-span-3">
              <Textarea
                label="Description"
                rows={2}
                value={entry.description}
                onChange={(event) => updateEntry(index, { description: event.target.value })}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function HrmsTimesheetsPage() {
  const currentUser = useCurrentUser();
  const me = currentUser.me;
  const dispatch = useAppDispatch();
  const allowed = can(me, "hrms.timesheets.view");
  const isAdmin = isHrmsAdmin(me);
  const canManage = can(me, "hrms.timesheets.manage");
  const canApprove = can(me, "hrms.timesheets.approve");

  const [statusTab, setStatusTab] = useState<"ALL" | HrTimesheetStatus>("ALL");
  const [saving, setSaving] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createEmployeeId, setCreateEmployeeId] = useState("");
  const [createWeekStart, setCreateWeekStart] = useState(currentMondayIso);
  const [createEntries, setCreateEntries] = useState<EntryRow[]>(() => [
    blankEntry(currentMondayIso()),
  ]);

  // Edit modal
  const [editTarget, setEditTarget] = useState<HrTimesheet | null>(null);
  const [editEntries, setEditEntries] = useState<EntryRow[]>([]);

  // Review modal
  const [review, setReview] = useState<ReviewState | null>(null);

  // View modal
  const [viewTarget, setViewTarget] = useState<HrTimesheet | null>(null);

  const { data: employees = [] } = useGetHrEmployeesQuery(undefined, { skip: !allowed });
  const employeeUserIds = new Map(
    employees.map((employee) => [employee.id, employee.userId ?? null]),
  );
  const activeEmployees = employees.filter((employee) => employee.status !== "EXITED");

  const {
    data: timesheets = [],
    isLoading,
    isError,
  } = useGetHrTimesheetsQuery(
    { status: statusTab === "ALL" ? undefined : statusTab },
    { skip: !allowed },
  );

  const [createTimesheet] = useCreateHrTimesheetMutation();
  const [updateTimesheet] = useUpdateHrTimesheetMutation();

  if (!allowed) {
    return (
      <AccessDenied
        title="Timesheets are not available"
        description="Your role does not include HRMS timesheets."
      />
    );
  }

  function notify(tone: "success" | "error", title: string, description?: string) {
    dispatch(pushToast({ tone, title, description }));
  }

  function openCreate() {
    const monday = currentMondayIso();
    setCreateEmployeeId(isAdmin && activeEmployees.length > 0 ? "" : "");
    setCreateWeekStart(monday);
    setCreateEntries([blankEntry(monday)]);
    setCreateOpen(true);
  }

  async function submitCreate() {
    if (!isMonday(createWeekStart)) {
      notify("error", "Invalid week", "Week start must be a Monday.");
      return;
    }
    if (isAdmin && !createEmployeeId) {
      notify("error", "Missing employee", "Choose the employee this timesheet is for.");
      return;
    }
    const entries = validateEntries(createEntries);
    if (!entries) {
      notify(
        "error",
        "Invalid entries",
        "Each entry needs a work date and hours greater than zero. Overtime cannot exceed hours.",
      );
      return;
    }
    setSaving(true);
    try {
      await createTimesheet({
        ...(isAdmin ? { employeeId: createEmployeeId } : {}),
        weekStart: createWeekStart,
        entries,
      }).unwrap();
      setCreateOpen(false);
      notify("success", "Timesheet saved as draft");
    } catch (err) {
      notify("error", "Could not save timesheet", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  function openEdit(timesheet: HrTimesheet) {
    setEditTarget(timesheet);
    setEditEntries(entriesFromTimesheet(timesheet));
  }

  async function submitEdit(action: "save" | "submit") {
    if (!editTarget) return;
    const entries = validateEntries(editEntries);
    if (!entries) {
      notify(
        "error",
        "Invalid entries",
        "Each entry needs a work date and hours greater than zero. Overtime cannot exceed hours.",
      );
      return;
    }
    setSaving(true);
    try {
      await updateTimesheet({
        id: editTarget.id,
        action,
        entries,
      }).unwrap();
      setEditTarget(null);
      notify("success", action === "submit" ? "Timesheet submitted" : "Draft saved");
    } catch (err) {
      notify("error", "Could not update timesheet", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitRowAction(timesheet: HrTimesheet, action: "submit") {
    setSaving(true);
    try {
      await updateTimesheet({ id: timesheet.id, action }).unwrap();
      notify("success", "Timesheet submitted for approval");
    } catch (err) {
      notify("error", "Could not submit timesheet", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitReview() {
    if (!review) return;
    setSaving(true);
    try {
      await updateTimesheet({
        id: review.timesheet.id,
        action: review.decision,
        reviewNote: review.reviewNote.trim() || null,
      }).unwrap();
      notify(
        "success",
        review.decision === "approve" ? "Timesheet approved" : "Timesheet rejected",
        `${review.timesheet.employeeName} · week of ${formatDate(review.timesheet.weekStart)}`,
      );
      setReview(null);
    } catch (err) {
      notify("error", "Could not review timesheet", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  function isOwner(timesheet: HrTimesheet): boolean {
    return employeeUserIds.get(timesheet.employeeId) === me.id;
  }

  function canReview(timesheet: HrTimesheet): boolean {
    return canApprove && (isAdmin || !isOwner(timesheet));
  }

  const columns: Column<HrTimesheet>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (timesheet) => (
        <div>
          <p className="text-sm font-medium text-ink">{timesheet.employeeName}</p>
          <p className="text-xs text-muted">{timesheet.employeeCode}</p>
        </div>
      ),
    },
    {
      key: "week",
      header: "Week",
      cell: (timesheet) => (
        <div>
          <p className="whitespace-nowrap text-xs font-medium text-ink">
            {formatDate(timesheet.weekStart)} →{" "}
            {formatDate(addDaysIso(timesheet.weekStart.slice(0, 10), 6))}
          </p>
          <p className="text-[11px] text-muted">{timesheet.entries.length} entry(s)</p>
        </div>
      ),
    },
    {
      key: "hours",
      header: "Hours",
      cell: (timesheet) => (
        <div>
          <p className="text-sm font-semibold text-ink">{timesheet.totalHours}h</p>
          {timesheet.overtimeHours > 0 ? (
            <p className="text-[11px] font-medium text-warning-700">
              +{timesheet.overtimeHours}h overtime
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (timesheet) => (
        <div className="space-y-1">
          <Badge tone={TIMESHEET_STATUS_TONE[timesheet.status]} dot>
            {titleLabel(timesheet.status)}
          </Badge>
          {timesheet.reviewNote ? (
            <p
              className="max-w-[180px] truncate text-[11px] text-muted"
              title={timesheet.reviewNote}
            >
              {timesheet.reviewNote}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "activity",
      header: "Activity",
      cell: (timesheet) => (
        <div className="space-y-0.5 text-[11px] text-muted">
          {timesheet.submittedAt ? <p>Submitted {formatDateTime(timesheet.submittedAt)}</p> : null}
          {timesheet.approvedAt ? <p>Reviewed {formatDateTime(timesheet.approvedAt)}</p> : null}
          {!timesheet.submittedAt && !timesheet.approvedAt ? <p>Not submitted</p> : null}
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (timesheet) => {
        const owner = isOwner(timesheet);
        const editable = owner && (timesheet.status === "DRAFT" || timesheet.status === "REJECTED");
        const reviewable = timesheet.status === "SUBMITTED" && canReview(timesheet);
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setViewTarget(timesheet)}
              icon={<Eye className="size-3.5" aria-hidden="true" />}
            >
              View
            </Button>
            {editable ? (
              <>
                <Button size="sm" variant="outline" onClick={() => openEdit(timesheet)}>
                  Edit
                </Button>
                {timesheet.status === "DRAFT" || timesheet.status === "REJECTED" ? (
                  <Button
                    size="sm"
                    loading={saving}
                    onClick={() => submitRowAction(timesheet, "submit")}
                  >
                    {timesheet.status === "REJECTED" ? "Resubmit" : "Submit"}
                  </Button>
                ) : null}
              </>
            ) : null}
            {reviewable ? (
              <>
                <Button
                  size="sm"
                  onClick={() => setReview({ timesheet, decision: "approve", reviewNote: "" })}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-danger-700"
                  onClick={() => setReview({ timesheet, decision: "reject", reviewNote: "" })}
                >
                  Reject
                </Button>
              </>
            ) : null}
          </div>
        );
      },
    },
  ];

  const statusTabs: Array<{ id: "ALL" | HrTimesheetStatus; label: string }> = [
    { id: "ALL", label: "All" },
    { id: "DRAFT", label: "Draft" },
    { id: "SUBMITTED", label: "Submitted" },
    { id: "APPROVED", label: "Approved" },
    { id: "REJECTED", label: "Rejected" },
  ];

  const editWeekEnd = editTarget ? addDaysIso(editTarget.weekStart.slice(0, 10), 6) : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Timesheets"
        eyebrow="HRMS"
        description="Weekly timesheets with project and task tracking, overtime and approval."
        actions={
          canManage ? (
            <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
              New timesheet
            </Button>
          ) : (
            <Badge tone="brand">Read only</Badge>
          )
        }
      />

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          ariaLabel="Filter timesheets by status"
          className="shadow-none"
          items={statusTabs}
          value={statusTab}
          onChange={(value) => setStatusTab(value as "ALL" | HrTimesheetStatus)}
        />
        <p className="text-xs text-muted">{timesheets.length} timesheet(s) in scope</p>
      </div>

      {isError ? (
        <p className="rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
          Could not load timesheets.
        </p>
      ) : null}

      <DataTable
        columns={columns}
        rows={timesheets}
        loading={isLoading}
        getRowId={(timesheet) => timesheet.id}
        emptyIcon={CheckSquare}
        emptyTitle="No timesheets"
        emptyDescription={
          canManage
            ? "Create a weekly timesheet to record project and task hours."
            : "No timesheets match this status."
        }
        emptyAction={
          canManage ? (
            <Button variant="outline" onClick={openCreate}>
              Create a timesheet
            </Button>
          ) : undefined
        }
      />

      {/* Create modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New timesheet"
        description="Pick the Monday that starts the week and add one or more time entries."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitCreate}>
              Save draft
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {isAdmin ? (
              <Select
                label="Employee"
                required
                placeholder="Select employee"
                value={createEmployeeId}
                options={activeEmployees.map((employee) => ({
                  value: employee.id,
                  label: `${employee.firstName} ${employee.lastName} · ${employee.employeeCode}`,
                }))}
                onChange={(event) => setCreateEmployeeId(event.target.value)}
              />
            ) : null}
            <Input
              label="Week start (Monday)"
              type="date"
              required
              value={createWeekStart}
              onChange={(event) => {
                const next = event.target.value;
                setCreateWeekStart(next);
                const parsed = new Date(`${next}T00:00:00.000Z`);
                if (!Number.isNaN(parsed.getTime()) && parsed.getUTCDay() === 1) {
                  setCreateEntries((current) =>
                    current.map((entry, index) =>
                      index === 0 ? { ...entry, workDate: next } : entry,
                    ),
                  );
                }
              }}
            />
          </div>
          <EntriesEditor
            entries={createEntries}
            onChange={setCreateEntries}
            weekStart={createWeekStart}
          />
        </div>
      </Modal>

      {/* Edit modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit timesheet"
        description={
          editTarget
            ? `${editTarget.employeeName} · week of ${formatDate(editTarget.weekStart)}`
            : undefined
        }
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditTarget(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="outline" loading={saving} onClick={() => submitEdit("save")}>
              Save draft
            </Button>
            <Button loading={saving} onClick={() => submitEdit("submit")}>
              Save &amp; submit
            </Button>
          </>
        }
      >
        {editTarget ? (
          <div className="space-y-4">
            <p className="rounded-xl border border-line bg-subtle px-4 py-3 text-xs text-muted">
              Week: {formatDate(editTarget.weekStart)} → {formatDate(editWeekEnd ?? "")}. Entry
              dates must fall within this week and daily totals cannot exceed 24 hours.
            </p>
            <EntriesEditor
              entries={editEntries}
              onChange={setEditEntries}
              weekStart={editTarget.weekStart.slice(0, 10)}
            />
          </div>
        ) : null}
      </Modal>

      {/* Review modal */}
      <Modal
        open={Boolean(review)}
        onClose={() => setReview(null)}
        title={review?.decision === "approve" ? "Approve timesheet" : "Reject timesheet"}
        description={
          review
            ? `${review.timesheet.employeeName} · week of ${formatDate(review.timesheet.weekStart)} · ${review.timesheet.totalHours}h${review.timesheet.overtimeHours > 0 ? ` (+${review.timesheet.overtimeHours}h overtime)` : ""}`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setReview(null)} disabled={saving}>
              Back
            </Button>
            <Button
              loading={saving}
              variant={review?.decision === "approve" ? "primary" : "danger"}
              onClick={submitReview}
            >
              {review?.decision === "approve" ? "Approve" : "Reject"}
            </Button>
          </>
        }
      >
        {review ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-subtle p-3">
              <p className="mb-2 text-[11px] font-medium text-muted">Entries</p>
              <ul className="divide-y divide-line text-xs">
                {review.timesheet.entries.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">
                        {formatDate(entry.workDate)} · {entry.hours}h
                        {entry.overtimeHours > 0 ? ` (+${entry.overtimeHours}h OT)` : ""}
                      </p>
                      <p className="text-muted">
                        {[entry.project, entry.task].filter(Boolean).join(" · ") ||
                          "No project/task"}
                        {entry.description ? ` — ${entry.description}` : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <Textarea
              label="Review note"
              rows={2}
              value={review.reviewNote}
              onChange={(event) =>
                setReview((current) =>
                  current ? { ...current, reviewNote: event.target.value } : current,
                )
              }
              placeholder="Optional note for the employee"
            />
          </div>
        ) : null}
      </Modal>

      {/* View modal */}
      <Modal
        open={Boolean(viewTarget)}
        onClose={() => setViewTarget(null)}
        title="Timesheet details"
        description={
          viewTarget
            ? `${viewTarget.employeeName} · ${formatDate(viewTarget.weekStart)} → ${formatDate(addDaysIso(viewTarget.weekStart.slice(0, 10), 6))}`
            : undefined
        }
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setViewTarget(null)}>
            Close
          </Button>
        }
      >
        {viewTarget ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={TIMESHEET_STATUS_TONE[viewTarget.status]} dot>
                {titleLabel(viewTarget.status)}
              </Badge>
              <Badge tone="neutral">{viewTarget.totalHours}h total</Badge>
              {viewTarget.overtimeHours > 0 ? (
                <Badge tone="warning">{viewTarget.overtimeHours}h overtime</Badge>
              ) : null}
            </div>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {viewTarget.entries.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{formatDate(entry.workDate)}</p>
                    <p className="text-xs text-muted">
                      {[entry.project, entry.task].filter(Boolean).join(" · ") || "No project/task"}
                    </p>
                    {entry.description ? (
                      <p className="mt-1 text-xs text-muted">{entry.description}</p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <p className="font-semibold text-ink">{entry.hours}h</p>
                    {entry.overtimeHours > 0 ? (
                      <p className="text-warning-700">+{entry.overtimeHours}h OT</p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            {viewTarget.reviewNote ? (
              <p className="rounded-xl border border-line bg-subtle px-4 py-3 text-xs text-muted">
                Review note: {viewTarget.reviewNote}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
