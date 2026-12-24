"use client";

import { CalendarDays, Clock, ListChecks, Plus, Timer } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  ATTENDANCE_SOURCE_LABEL,
  ATTENDANCE_SOURCES,
  ATTENDANCE_STATUS_LABEL,
  ATTENDANCE_STATUS_TONE,
  ATTENDANCE_STATUSES,
  errorText,
  REGULARIZATION_STATUS_TONE,
  titleLabel,
  todayIso,
  WEEKDAYS,
} from "@/features/hrms/ui";
import { formatDate } from "@/lib/format";
import { can, isHrmsAdmin } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateHrAttendanceMutation,
  useCreateHrRegularizationMutation,
  useCreateHrRosterMutation,
  useCreateHrShiftMutation,
  useDecideHrRegularizationMutation,
  useDeleteHrAttendanceMutation,
  useDeleteHrRosterMutation,
  useDeleteHrShiftMutation,
  useGetHrAttendanceQuery,
  useGetHrEmployeesQuery,
  useGetHrRegularizationsQuery,
  useGetHrRostersQuery,
  useGetHrShiftsQuery,
  useUpdateHrAttendanceMutation,
  useUpdateHrShiftMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type {
  HrAttendance,
  HrAttendanceSource,
  HrAttendanceStatus,
  HrRegularization,
  HrRosterEntry,
  HrShift,
} from "@/types/hrms";

type AttendanceTab = "attendance" | "regularizations" | "rosters" | "shifts";
type Decision = "APPROVED" | "REJECTED";

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

function emptyAttendanceForm() {
  return {
    employeeId: "",
    date: todayIso(),
    status: "PRESENT" as HrAttendanceStatus,
    checkIn: "",
    checkOut: "",
    lateMinutes: "",
    source: "MANUAL" as HrAttendanceSource,
    note: "",
  };
}

function attendanceToForm(row: HrAttendance) {
  return {
    employeeId: row.employeeId,
    date: row.date.slice(0, 10),
    status: row.status,
    checkIn: row.checkIn ?? "",
    checkOut: row.checkOut ?? "",
    lateMinutes: row.lateMinutes ? String(row.lateMinutes) : "",
    source: row.source,
    note: row.note ?? "",
  };
}

function emptyRegularizationForm() {
  return {
    employeeId: "",
    date: todayIso(),
    requestedStatus: "PRESENT" as HrAttendanceStatus,
    reason: "",
  };
}

function emptyRosterForm(employees: Array<{ id: string }>) {
  return {
    employeeId: employees.length === 1 ? (employees[0]?.id ?? "") : "",
    shiftId: "",
    date: todayIso(),
    note: "",
  };
}

function emptyShiftForm() {
  return {
    id: "",
    name: "",
    startTime: "09:00",
    endTime: "17:30",
    graceMinutes: "10",
    weeklyOffDays: [0, 6] as number[],
  };
}

function shiftToForm(shift: HrShift) {
  return {
    id: shift.id,
    name: shift.name,
    startTime: shift.startTime,
    endTime: shift.endTime,
    graceMinutes: String(shift.graceMinutes),
    weeklyOffDays: [...shift.weeklyOffDays],
  };
}

export default function HrmsAttendancePage() {
  const currentUser = useCurrentUser();
  const me = currentUser.me;
  const dispatch = useAppDispatch();
  const allowed = can(me, "hrms.attendance.view");
  const isAdmin = isHrmsAdmin(me);
  const canApprove = can(me, "hrms.attendance.approve");

  const [tab, setTab] = useState<AttendanceTab>("attendance");
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Attendance filters
  const [attendanceDate, setAttendanceDate] = useState("");
  const [attendanceStatus, setAttendanceStatus] = useState<"" | HrAttendanceStatus>("");
  const [attendanceSource, setAttendanceSource] = useState<"" | HrAttendanceSource>("");
  const [attendanceEmployee, setAttendanceEmployee] = useState("");

  // Regularization filter
  const [regularizationStatus, setRegularizationStatus] = useState("");

  // Roster filter
  const [rosterDate, setRosterDate] = useState("");

  // Attendance modal
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [attendanceEditId, setAttendanceEditId] = useState<string | null>(null);
  const [attendanceForm, setAttendanceForm] = useState(emptyAttendanceForm);

  // Regularization modal + decision
  const [regularizationOpen, setRegularizationOpen] = useState(false);
  const [regularizationForm, setRegularizationForm] = useState(emptyRegularizationForm);
  const [regularizationDecision, setRegularizationDecision] = useState<{
    request: HrRegularization;
    decision: Decision;
    reviewNote: string;
  } | null>(null);

  // Roster modal
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterForm, setRosterForm] = useState(() => emptyRosterForm([]));

  // Shift modal
  const [shiftOpen, setShiftOpen] = useState(false);
  const [shiftForm, setShiftForm] = useState(emptyShiftForm);

  const { data: employees = [] } = useGetHrEmployeesQuery(undefined, { skip: !allowed });
  const { data: shifts = [] } = useGetHrShiftsQuery({ includeInactive: true }, { skip: !allowed });
  const activeShifts = shifts.filter((shift) => shift.isActive);
  const activeEmployees = employees.filter((employee) => employee.status !== "EXITED");

  const {
    data: attendance = [],
    isLoading: loadingAttendance,
    isError: attendanceError,
  } = useGetHrAttendanceQuery(
    {
      date: attendanceDate || undefined,
      status: attendanceStatus || undefined,
      source: attendanceSource || undefined,
      employeeId: attendanceEmployee || undefined,
    },
    { skip: !allowed || tab !== "attendance" },
  );

  const {
    data: regularizations = [],
    isLoading: loadingRegularizations,
    isError: regularizationsError,
  } = useGetHrRegularizationsQuery(
    { status: (regularizationStatus || undefined) as HrRegularization["status"] | undefined },
    { skip: !allowed || tab !== "regularizations" },
  );

  const {
    data: rosters = [],
    isLoading: loadingRosters,
    isError: rostersError,
  } = useGetHrRostersQuery(
    { date: rosterDate || undefined },
    { skip: !allowed || tab !== "rosters" },
  );

  const [createAttendance] = useCreateHrAttendanceMutation();
  const [updateAttendance] = useUpdateHrAttendanceMutation();
  const [deleteAttendance] = useDeleteHrAttendanceMutation();
  const [createRegularization] = useCreateHrRegularizationMutation();
  const [decideRegularization] = useDecideHrRegularizationMutation();
  const [createRoster] = useCreateHrRosterMutation();
  const [deleteRoster] = useDeleteHrRosterMutation();
  const [createShift] = useCreateHrShiftMutation();
  const [updateShift] = useUpdateHrShiftMutation();
  const [deleteShift] = useDeleteHrShiftMutation();

  if (!allowed) {
    return (
      <AccessDenied
        title="Attendance is not available"
        description="Your role does not include HRMS attendance records."
      />
    );
  }

  function notify(tone: "success" | "error", title: string, description?: string) {
    dispatch(pushToast({ tone, title, description }));
  }

  function openCreateAttendance() {
    setAttendanceEditId(null);
    setAttendanceForm(emptyAttendanceForm());
    setAttendanceOpen(true);
  }

  function openEditAttendance(row: HrAttendance) {
    setAttendanceEditId(row.id);
    setAttendanceForm(attendanceToForm(row));
    setAttendanceOpen(true);
  }

  async function submitAttendance() {
    if (!attendanceForm.date || !attendanceForm.status) {
      notify("error", "Missing fields", "Date and status are required.");
      return;
    }
    if (!attendanceEditId && canApprove && !attendanceForm.employeeId) {
      notify("error", "Missing employee", "Choose the employee to record attendance for.");
      return;
    }
    const lateMinutes = attendanceForm.lateMinutes.trim()
      ? Number(attendanceForm.lateMinutes)
      : null;
    const payload = {
      date: attendanceForm.date,
      status: attendanceForm.status,
      checkIn: attendanceForm.checkIn || null,
      checkOut: attendanceForm.checkOut || null,
      lateMinutes,
      source: attendanceForm.source,
      note: attendanceForm.note.trim() || null,
    };
    setSaving(true);
    try {
      if (attendanceEditId) {
        await updateAttendance({ id: attendanceEditId, data: payload }).unwrap();
        notify("success", "Attendance updated");
      } else {
        await createAttendance({
          ...(canApprove ? { employeeId: attendanceForm.employeeId } : {}),
          ...payload,
        }).unwrap();
        notify("success", "Attendance recorded");
      }
      setAttendanceOpen(false);
    } catch (err) {
      notify("error", "Could not save attendance", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitRegularization() {
    if (regularizationForm.reason.trim().length < 3) {
      notify("error", "Reason required", "Add at least a few words explaining the correction.");
      return;
    }
    if (isAdmin && !regularizationForm.employeeId) {
      notify("error", "Missing employee", "Choose the employee this request is for.");
      return;
    }
    setSaving(true);
    try {
      await createRegularization({
        ...(isAdmin ? { employeeId: regularizationForm.employeeId } : {}),
        date: regularizationForm.date,
        requestedStatus: regularizationForm.requestedStatus,
        reason: regularizationForm.reason.trim(),
      }).unwrap();
      setRegularizationOpen(false);
      setRegularizationForm(emptyRegularizationForm());
      notify("success", "Regularization requested");
    } catch (err) {
      notify("error", "Could not request regularization", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitRegularizationDecision() {
    if (!regularizationDecision) return;
    setSaving(true);
    try {
      await decideRegularization({
        id: regularizationDecision.request.id,
        decision: regularizationDecision.decision,
        reviewNote: regularizationDecision.reviewNote.trim() || null,
      }).unwrap();
      notify(
        "success",
        regularizationDecision.decision === "APPROVED"
          ? "Regularization approved"
          : "Regularization rejected",
      );
      setRegularizationDecision(null);
    } catch (err) {
      notify("error", "Could not record decision", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitRoster() {
    if (!rosterForm.employeeId || !rosterForm.shiftId || !rosterForm.date) {
      notify("error", "Missing fields", "Employee, shift and date are required.");
      return;
    }
    setSaving(true);
    try {
      await createRoster({
        employeeId: rosterForm.employeeId,
        shiftId: rosterForm.shiftId,
        date: rosterForm.date,
        note: rosterForm.note.trim() || null,
      }).unwrap();
      setRosterOpen(false);
      notify("success", "Roster assigned");
    } catch (err) {
      notify("error", "Could not assign roster", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitShift() {
    if (!shiftForm.name.trim() || !shiftForm.startTime || !shiftForm.endTime) {
      notify("error", "Missing fields", "Shift name, start and end times are required.");
      return;
    }
    const graceMinutes = Number(shiftForm.graceMinutes || "0");
    setSaving(true);
    try {
      if (shiftForm.id) {
        await updateShift({
          id: shiftForm.id,
          data: {
            name: shiftForm.name.trim(),
            startTime: shiftForm.startTime,
            endTime: shiftForm.endTime,
            graceMinutes: Number.isFinite(graceMinutes) ? graceMinutes : 0,
            weeklyOffDays: shiftForm.weeklyOffDays,
          },
        }).unwrap();
        notify("success", "Shift updated");
      } else {
        await createShift({
          name: shiftForm.name.trim(),
          startTime: shiftForm.startTime,
          endTime: shiftForm.endTime,
          graceMinutes: Number.isFinite(graceMinutes) ? graceMinutes : 0,
          weeklyOffDays: shiftForm.weeklyOffDays,
        }).unwrap();
        notify("success", "Shift created");
      }
      setShiftOpen(false);
    } catch (err) {
      notify("error", "Could not save shift", errorText(err));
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

  const attendanceColumns: Column<HrAttendance>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-ink">{row.employeeName}</p>
          <p className="text-xs text-muted">{row.employeeCode}</p>
        </div>
      ),
    },
    {
      key: "date",
      header: "Date",
      cell: (row) => (
        <span className="whitespace-nowrap text-sm text-ink">{formatDate(row.date)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <Badge tone={ATTENDANCE_STATUS_TONE[row.status]} dot>
          {ATTENDANCE_STATUS_LABEL[row.status]}
        </Badge>
      ),
    },
    {
      key: "times",
      header: "Check in / out",
      cell: (row) => (
        <div>
          <p className="whitespace-nowrap text-xs text-ink">
            {row.checkIn ?? "—"} → {row.checkOut ?? "—"}
          </p>
          {row.lateMinutes > 0 ? (
            <p className="text-[11px] font-medium text-warning-700">{row.lateMinutes} min late</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "source",
      header: "Source",
      cell: (row) => <Badge tone="neutral">{ATTENDANCE_SOURCE_LABEL[row.source]}</Badge>,
    },
    {
      key: "note",
      header: "Note",
      cell: (row) => (
        <span className="block max-w-[200px] truncate text-xs text-muted" title={row.note ?? ""}>
          {row.note || "—"}
        </span>
      ),
    },
  ];
  if (canApprove) {
    attendanceColumns.push({
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" onClick={() => openEditAttendance(row)}>
            Edit
          </Button>
          {isAdmin ? (
            <Button
              size="sm"
              variant="outline"
              className="text-danger-700"
              onClick={() =>
                setConfirmState({
                  title: "Delete attendance record?",
                  description: `${row.employeeName} · ${formatDate(row.date)} · ${ATTENDANCE_STATUS_LABEL[row.status]}`,
                  confirmLabel: "Delete record",
                  run: async () => {
                    try {
                      await deleteAttendance(row.id).unwrap();
                      notify("success", "Attendance deleted");
                    } catch (err) {
                      notify("error", "Could not delete attendance", errorText(err));
                    }
                  },
                })
              }
            >
              Delete
            </Button>
          ) : null}
        </div>
      ),
    });
  }

  const regularizationColumns: Column<HrRegularization>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-ink">{row.employeeName}</p>
          <p className="text-xs text-muted">{row.employeeCode}</p>
        </div>
      ),
    },
    {
      key: "date",
      header: "Date",
      cell: (row) => (
        <span className="whitespace-nowrap text-sm text-ink">{formatDate(row.date)}</span>
      ),
    },
    {
      key: "requested",
      header: "Requested status",
      cell: (row) => (
        <Badge tone={ATTENDANCE_STATUS_TONE[row.requestedStatus]}>
          {ATTENDANCE_STATUS_LABEL[row.requestedStatus]}
        </Badge>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      cell: (row) => (
        <div className="max-w-[260px]">
          <p className="text-xs text-ink">{row.reason}</p>
          {row.reviewNote ? (
            <p className="mt-1 text-[11px] text-muted">Review: {row.reviewNote}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <Badge tone={REGULARIZATION_STATUS_TONE[row.status]} dot>
          {titleLabel(row.status)}
        </Badge>
      ),
    },
  ];
  if (canApprove) {
    regularizationColumns.push({
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (row) =>
        row.status === "PENDING" ? (
          <div className="flex justify-end gap-1.5">
            <Button
              size="sm"
              onClick={() =>
                setRegularizationDecision({ request: row, decision: "APPROVED", reviewNote: "" })
              }
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-danger-700"
              onClick={() =>
                setRegularizationDecision({ request: row, decision: "REJECTED", reviewNote: "" })
              }
            >
              Reject
            </Button>
          </div>
        ) : (
          <span className="text-xs text-muted">—</span>
        ),
    });
  }

  const rosterColumns: Column<HrRosterEntry>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-ink">{row.employeeName}</p>
          <p className="text-xs text-muted">{row.employeeCode}</p>
        </div>
      ),
    },
    {
      key: "date",
      header: "Date",
      cell: (row) => (
        <span className="whitespace-nowrap text-sm text-ink">{formatDate(row.date)}</span>
      ),
    },
    {
      key: "shift",
      header: "Shift",
      cell: (row) => (
        <div>
          <p className="text-sm text-ink">{row.shiftName}</p>
          <p className="text-xs text-muted">
            {row.shiftStart} – {row.shiftEnd}
          </p>
        </div>
      ),
    },
    {
      key: "note",
      header: "Note",
      cell: (row) => <span className="text-xs text-muted">{row.note || "—"}</span>,
    },
  ];
  if (isAdmin) {
    rosterColumns.push({
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (row) => (
        <Button
          size="sm"
          variant="outline"
          className="text-danger-700"
          onClick={() =>
            setConfirmState({
              title: "Remove roster assignment?",
              description: `${row.employeeName} · ${row.shiftName} · ${formatDate(row.date)}`,
              confirmLabel: "Remove",
              run: async () => {
                try {
                  await deleteRoster(row.id).unwrap();
                  notify("success", "Roster entry removed");
                } catch (err) {
                  notify("error", "Could not remove roster entry", errorText(err));
                }
              },
            })
          }
        >
          Remove
        </Button>
      ),
    });
  }

  const shiftColumns: Column<HrShift>[] = [
    {
      key: "name",
      header: "Shift",
      cell: (shift) => <span className="text-sm font-medium text-ink">{shift.name}</span>,
    },
    {
      key: "hours",
      header: "Hours",
      cell: (shift) => (
        <span className="whitespace-nowrap text-sm text-ink">
          {shift.startTime} – {shift.endTime}
        </span>
      ),
    },
    {
      key: "grace",
      header: "Grace",
      cell: (shift) => <span className="text-sm text-ink">{shift.graceMinutes} min</span>,
    },
    {
      key: "weeklyOff",
      header: "Weekly off",
      cell: (shift) => (
        <span className="text-xs text-muted">
          {shift.weeklyOffDays.length > 0
            ? shift.weeklyOffDays.map((day) => WEEKDAYS[day] ?? day).join(", ")
            : "None"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (shift) => (
        <Badge tone={shift.isActive ? "success" : "neutral"} dot>
          {shift.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
  ];
  if (isAdmin) {
    shiftColumns.push({
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (shift) => (
        <div className="flex justify-end gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setShiftForm(shiftToForm(shift));
              setShiftOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                if (shift.isActive) {
                  await deleteShift(shift.id).unwrap();
                  notify("success", "Shift deactivated");
                } else {
                  await updateShift({ id: shift.id, data: { isActive: true } }).unwrap();
                  notify("success", "Shift reactivated");
                }
              } catch (err) {
                notify("error", "Could not update shift", errorText(err));
              }
            }}
          >
            {shift.isActive ? "Deactivate" : "Reactivate"}
          </Button>
        </div>
      ),
    });
  }

  function toggleWeeklyOff(day: number) {
    setShiftForm((current) => ({
      ...current,
      weeklyOffDays: current.weeklyOffDays.includes(day)
        ? current.weeklyOffDays.filter((value) => value !== day)
        : [...current.weeklyOffDays, day].sort((a, b) => a - b),
    }));
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance"
        eyebrow="HRMS"
        description="Daily attendance capture, regularizations, rosters and shift patterns."
        actions={
          tab === "attendance" ? (
            <Button
              onClick={openCreateAttendance}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Record attendance
            </Button>
          ) : tab === "regularizations" ? (
            <Button
              onClick={() => {
                setRegularizationForm(emptyRegularizationForm());
                setRegularizationOpen(true);
              }}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Request regularization
            </Button>
          ) : tab === "rosters" && canApprove ? (
            <Button
              onClick={() => {
                setRosterForm(emptyRosterForm(activeEmployees));
                setRosterOpen(true);
              }}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Assign roster
            </Button>
          ) : tab === "shifts" && isAdmin ? (
            <Button
              onClick={() => {
                setShiftForm(emptyShiftForm());
                setShiftOpen(true);
              }}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              New shift
            </Button>
          ) : (
            <Badge tone="brand">
              {isAdmin ? "HR admin" : canApprove ? "Approver" : "Self service"}
            </Badge>
          )
        }
      />

      <Tabs
        ariaLabel="Attendance sections"
        items={[
          { id: "attendance", label: "Attendance" },
          { id: "regularizations", label: "Regularizations" },
          { id: "rosters", label: "Rosters" },
          { id: "shifts", label: "Shifts", count: shifts.length },
        ]}
        value={tab}
        onChange={(value) => setTab(value as AttendanceTab)}
      />

      {tab === "attendance" ? (
        <div className="space-y-4">
          <div className="grid gap-3 rounded-xl border border-line bg-surface p-3 shadow-card sm:grid-cols-2 xl:grid-cols-4">
            <Input
              label="Date"
              type="date"
              value={attendanceDate}
              onChange={(event) => setAttendanceDate(event.target.value)}
            />
            <Select
              label="Status"
              placeholder="All statuses"
              value={attendanceStatus}
              options={ATTENDANCE_STATUSES.map((status) => ({
                value: status,
                label: ATTENDANCE_STATUS_LABEL[status],
              }))}
              onChange={(event) =>
                setAttendanceStatus(event.target.value as "" | HrAttendanceStatus)
              }
            />
            <Select
              label="Source"
              placeholder="All sources"
              value={attendanceSource}
              options={ATTENDANCE_SOURCES.map((source) => ({
                value: source,
                label: ATTENDANCE_SOURCE_LABEL[source],
              }))}
              onChange={(event) =>
                setAttendanceSource(event.target.value as "" | HrAttendanceSource)
              }
            />
            {canApprove ? (
              <Select
                label="Employee"
                placeholder="All employees"
                value={attendanceEmployee}
                options={employees.map((employee) => ({
                  value: employee.id,
                  label: `${employee.firstName} ${employee.lastName}`,
                }))}
                onChange={(event) => setAttendanceEmployee(event.target.value)}
              />
            ) : null}
          </div>
          {attendanceError ? (
            <p className="rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
              Could not load attendance records.
            </p>
          ) : null}
          <DataTable
            columns={attendanceColumns}
            rows={attendance}
            loading={loadingAttendance}
            getRowId={(row) => row.id}
            emptyIcon={Clock}
            emptyTitle="No attendance records"
            emptyDescription="Record attendance for a date or adjust the filters above."
          />
        </div>
      ) : null}

      {tab === "regularizations" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-3 shadow-card">
            <div className="w-48">
              <Select
                label="Status"
                placeholder="All statuses"
                value={regularizationStatus}
                options={["PENDING", "APPROVED", "REJECTED"].map((status) => ({
                  value: status,
                  label: titleLabel(status),
                }))}
                onChange={(event) => setRegularizationStatus(event.target.value)}
              />
            </div>
            <p className="pb-2 text-xs text-muted">
              Approved regularizations overwrite the attendance record for that date.
            </p>
          </div>
          {regularizationsError ? (
            <p className="rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
              Could not load regularizations.
            </p>
          ) : null}
          <DataTable
            columns={regularizationColumns}
            rows={regularizations}
            loading={loadingRegularizations}
            getRowId={(row) => row.id}
            emptyIcon={ListChecks}
            emptyTitle="No regularization requests"
            emptyDescription="Requested corrections to attendance appear here for approval."
          />
        </div>
      ) : null}

      {tab === "rosters" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-3 shadow-card">
            <div className="w-48">
              <Input
                label="Roster date"
                type="date"
                value={rosterDate}
                onChange={(event) => setRosterDate(event.target.value)}
              />
            </div>
            <p className="pb-2 text-xs text-muted">
              Roster assignments can be upserted per employee and date.
            </p>
          </div>
          {rostersError ? (
            <p className="rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
              Could not load rosters.
            </p>
          ) : null}
          <DataTable
            columns={rosterColumns}
            rows={rosters}
            loading={loadingRosters}
            getRowId={(row) => row.id}
            emptyIcon={CalendarDays}
            emptyTitle="No roster entries"
            emptyDescription="Assign a shift to an employee and date to build the roster."
          />
        </div>
      ) : null}

      {tab === "shifts" ? (
        <DataTable
          columns={shiftColumns}
          rows={shifts}
          getRowId={(row) => row.id}
          emptyIcon={Timer}
          emptyTitle="No shifts configured"
          emptyDescription="Create shift patterns with start, end, grace and weekly-off days."
        />
      ) : null}

      {/* Attendance modal */}
      <Modal
        open={attendanceOpen}
        onClose={() => setAttendanceOpen(false)}
        title={attendanceEditId ? "Edit attendance" : "Record attendance"}
        description={
          attendanceEditId
            ? "Update the attendance status, timings, source and note."
            : "Attendance is one record per employee per day; future dates are rejected."
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setAttendanceOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitAttendance}>
              {attendanceEditId ? "Save changes" : "Record attendance"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {!attendanceEditId && canApprove ? (
            <div className="sm:col-span-2">
              <Select
                label="Employee"
                required
                placeholder="Select employee"
                value={attendanceForm.employeeId}
                options={activeEmployees.map((employee) => ({
                  value: employee.id,
                  label: `${employee.firstName} ${employee.lastName} · ${employee.employeeCode}`,
                }))}
                onChange={(event) =>
                  setAttendanceForm({ ...attendanceForm, employeeId: event.target.value })
                }
              />
            </div>
          ) : null}
          <Input
            label="Date"
            type="date"
            required
            disabled={Boolean(attendanceEditId)}
            max={todayIso()}
            value={attendanceForm.date}
            onChange={(event) => setAttendanceForm({ ...attendanceForm, date: event.target.value })}
          />
          <Select
            label="Status"
            required
            value={attendanceForm.status}
            options={ATTENDANCE_STATUSES.map((status) => ({
              value: status,
              label: ATTENDANCE_STATUS_LABEL[status],
            }))}
            onChange={(event) =>
              setAttendanceForm({
                ...attendanceForm,
                status: event.target.value as HrAttendanceStatus,
              })
            }
          />
          <Input
            label="Check in"
            type="time"
            value={attendanceForm.checkIn}
            onChange={(event) =>
              setAttendanceForm({ ...attendanceForm, checkIn: event.target.value })
            }
          />
          <Input
            label="Check out"
            type="time"
            value={attendanceForm.checkOut}
            onChange={(event) =>
              setAttendanceForm({ ...attendanceForm, checkOut: event.target.value })
            }
          />
          <Input
            label="Late minutes"
            type="number"
            min="0"
            max="1440"
            value={attendanceForm.lateMinutes}
            onChange={(event) =>
              setAttendanceForm({ ...attendanceForm, lateMinutes: event.target.value })
            }
          />
          <Select
            label="Source"
            value={attendanceForm.source}
            options={ATTENDANCE_SOURCES.map((source) => ({
              value: source,
              label: ATTENDANCE_SOURCE_LABEL[source],
            }))}
            onChange={(event) =>
              setAttendanceForm({
                ...attendanceForm,
                source: event.target.value as HrAttendanceSource,
              })
            }
          />
          <div className="sm:col-span-2">
            <Textarea
              label="Note"
              rows={2}
              value={attendanceForm.note}
              onChange={(event) =>
                setAttendanceForm({ ...attendanceForm, note: event.target.value })
              }
            />
          </div>
        </div>
      </Modal>

      {/* Regularization request modal */}
      <Modal
        open={regularizationOpen}
        onClose={() => setRegularizationOpen(false)}
        title="Request regularization"
        description="Ask for an attendance correction on a past or present date."
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setRegularizationOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button loading={saving} onClick={submitRegularization}>
              Submit request
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {isAdmin ? (
            <div className="sm:col-span-2">
              <Select
                label="Employee"
                required
                placeholder="Select employee"
                value={regularizationForm.employeeId}
                options={activeEmployees.map((employee) => ({
                  value: employee.id,
                  label: `${employee.firstName} ${employee.lastName} · ${employee.employeeCode}`,
                }))}
                onChange={(event) =>
                  setRegularizationForm({ ...regularizationForm, employeeId: event.target.value })
                }
              />
            </div>
          ) : null}
          <Input
            label="Date"
            type="date"
            required
            max={todayIso()}
            value={regularizationForm.date}
            onChange={(event) =>
              setRegularizationForm({ ...regularizationForm, date: event.target.value })
            }
          />
          <Select
            label="Requested status"
            required
            value={regularizationForm.requestedStatus}
            options={ATTENDANCE_STATUSES.map((status) => ({
              value: status,
              label: ATTENDANCE_STATUS_LABEL[status],
            }))}
            onChange={(event) =>
              setRegularizationForm({
                ...regularizationForm,
                requestedStatus: event.target.value as HrAttendanceStatus,
              })
            }
          />
          <div className="sm:col-span-2">
            <Textarea
              label="Reason"
              required
              rows={3}
              value={regularizationForm.reason}
              onChange={(event) =>
                setRegularizationForm({ ...regularizationForm, reason: event.target.value })
              }
              placeholder="Explain why the attendance needs correction"
            />
          </div>
        </div>
      </Modal>

      {/* Regularization decision modal */}
      <Modal
        open={Boolean(regularizationDecision)}
        onClose={() => setRegularizationDecision(null)}
        title={
          regularizationDecision?.decision === "APPROVED"
            ? "Approve regularization"
            : "Reject regularization"
        }
        description={
          regularizationDecision
            ? `${regularizationDecision.request.employeeName} · ${formatDate(regularizationDecision.request.date)} · ${ATTENDANCE_STATUS_LABEL[regularizationDecision.request.requestedStatus]}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setRegularizationDecision(null)}
              disabled={saving}
            >
              Back
            </Button>
            <Button
              loading={saving}
              variant={regularizationDecision?.decision === "APPROVED" ? "primary" : "danger"}
              onClick={submitRegularizationDecision}
            >
              {regularizationDecision?.decision === "APPROVED" ? "Approve" : "Reject"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="rounded-xl border border-line bg-subtle px-4 py-3 text-xs text-muted">
            {regularizationDecision?.request.employeeName}: “
            {regularizationDecision?.request.reason}”
          </p>
          <Textarea
            label="Review note"
            rows={2}
            value={regularizationDecision?.reviewNote ?? ""}
            onChange={(event) =>
              setRegularizationDecision((current) =>
                current ? { ...current, reviewNote: event.target.value } : current,
              )
            }
            placeholder="Optional note for the employee"
          />
        </div>
      </Modal>

      {/* Roster modal */}
      <Modal
        open={rosterOpen}
        onClose={() => setRosterOpen(false)}
        title="Assign roster"
        description="Assignments are unique per employee and date; saving an existing date replaces the shift."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setRosterOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitRoster}>
              Assign roster
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Employee"
            required
            placeholder="Select employee"
            value={rosterForm.employeeId}
            options={activeEmployees.map((employee) => ({
              value: employee.id,
              label: `${employee.firstName} ${employee.lastName} · ${employee.employeeCode}`,
            }))}
            onChange={(event) => setRosterForm({ ...rosterForm, employeeId: event.target.value })}
          />
          <Select
            label="Shift"
            required
            placeholder="Select shift"
            value={rosterForm.shiftId}
            options={activeShifts.map((shift) => ({
              value: shift.id,
              label: `${shift.name} (${shift.startTime} – ${shift.endTime})`,
            }))}
            onChange={(event) => setRosterForm({ ...rosterForm, shiftId: event.target.value })}
          />
          <Input
            label="Date"
            type="date"
            required
            value={rosterForm.date}
            onChange={(event) => setRosterForm({ ...rosterForm, date: event.target.value })}
          />
          <Input
            label="Note"
            value={rosterForm.note}
            onChange={(event) => setRosterForm({ ...rosterForm, note: event.target.value })}
          />
        </div>
      </Modal>

      {/* Shift modal */}
      <Modal
        open={shiftOpen}
        onClose={() => setShiftOpen(false)}
        title={shiftForm.id ? "Edit shift" : "New shift"}
        description="Shifts define working hours, grace period and weekly-off days."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setShiftOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitShift}>
              {shiftForm.id ? "Save changes" : "Create shift"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Shift name"
            required
            value={shiftForm.name}
            onChange={(event) => setShiftForm({ ...shiftForm, name: event.target.value })}
            placeholder="General shift"
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Start time"
              type="time"
              required
              value={shiftForm.startTime}
              onChange={(event) => setShiftForm({ ...shiftForm, startTime: event.target.value })}
            />
            <Input
              label="End time"
              type="time"
              required
              value={shiftForm.endTime}
              onChange={(event) => setShiftForm({ ...shiftForm, endTime: event.target.value })}
            />
            <Input
              label="Grace minutes"
              type="number"
              min="0"
              max="240"
              value={shiftForm.graceMinutes}
              onChange={(event) => setShiftForm({ ...shiftForm, graceMinutes: event.target.value })}
            />
          </div>
          <div>
            <p className="mb-2 text-[11px] font-medium text-muted">Weekly off days</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {WEEKDAYS.map((day, index) => (
                <Checkbox
                  key={day}
                  label={day}
                  checked={shiftForm.weeklyOffDays.includes(index)}
                  onChange={() => toggleWeeklyOff(index)}
                />
              ))}
            </div>
          </div>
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
