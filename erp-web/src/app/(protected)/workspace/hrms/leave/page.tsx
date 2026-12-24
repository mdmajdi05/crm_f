"use client";

import { CalendarDays, CalendarOff, Check, Layers, Plus, Settings2, Wallet, X } from "lucide-react";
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
  currentYear,
  errorText,
  LEAVE_STATUS_TONE,
  titleLabel,
  todayIso,
} from "@/features/hrms/ui";
import { formatDate } from "@/lib/format";
import { can, isHrmsAdmin } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useAdjustHrBalanceMutation,
  useCancelHrLeaveRequestMutation,
  useCreateHrHolidayMutation,
  useCreateHrLeaveRequestMutation,
  useCreateHrLeaveTypeMutation,
  useDecideHrLeaveRequestMutation,
  useDeleteHrHolidayMutation,
  useGetHrEmployeesQuery,
  useGetHrHolidaysQuery,
  useGetHrLeaveBalancesQuery,
  useGetHrLeaveRequestsQuery,
  useGetHrLeaveTypesQuery,
  useUpdateHrLeaveTypeMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type {
  HrHoliday,
  HrLeaveBalance,
  HrLeaveRequest,
  HrLeaveRequestStatus,
  HrLeaveType,
} from "@/types/hrms";

type LeaveTab = "requests" | "balances" | "types" | "holidays";
type Decision = "APPROVED" | "REJECTED";

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

function emptyRequestForm() {
  return {
    employeeId: "",
    leaveTypeId: "",
    startDate: todayIso(),
    endDate: todayIso(),
    days: "",
    reason: "",
  };
}

function emptyBalanceForm(year: number) {
  return {
    employeeId: "",
    leaveTypeId: "",
    year: String(year),
    entitled: "",
    carriedForward: "",
    adjusted: "",
    used: "",
  };
}

function balanceToForm(balance: HrLeaveBalance) {
  return {
    employeeId: balance.employeeId,
    leaveTypeId: balance.leaveTypeId,
    year: String(balance.year),
    entitled: String(balance.entitled),
    carriedForward: String(balance.carriedForward),
    adjusted: String(balance.adjusted),
    used: String(balance.used),
  };
}

function emptyLeaveTypeForm() {
  return {
    id: "",
    code: "",
    name: "",
    annualQuota: "0",
    carryForwardMax: "0",
    maxConsecutiveDays: "",
    requiresDocument: false,
    isPaid: true,
  };
}

function leaveTypeToForm(type: HrLeaveType) {
  return {
    id: type.id,
    code: type.code,
    name: type.name,
    annualQuota: String(type.annualQuota),
    carryForwardMax: String(type.carryForwardMax),
    maxConsecutiveDays: type.maxConsecutiveDays ? String(type.maxConsecutiveDays) : "",
    requiresDocument: type.requiresDocument,
    isPaid: type.isPaid,
  };
}

function emptyHolidayForm() {
  return { name: "", date: todayIso(), location: "ALL" };
}

function maxIso(a: string, b: string): string {
  return a > b ? a : b;
}

function numberOrUndefined(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export default function HrmsLeavePage() {
  const currentUser = useCurrentUser();
  const me = currentUser.me;
  const dispatch = useAppDispatch();
  const allowed = can(me, "hrms.leave.view");
  const canRequest = can(me, "hrms.leave.request");
  const canApprove = can(me, "hrms.leave.approve");
  const isAdmin = isHrmsAdmin(me);

  const [tab, setTab] = useState<LeaveTab>("requests");
  const [statusTab, setStatusTab] = useState<"ALL" | HrLeaveRequestStatus>("ALL");
  const [balanceYear, setBalanceYear] = useState(String(currentYear()));
  const [holidayYear, setHolidayYear] = useState(String(currentYear()));
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirming, setConfirming] = useState(false);

  const [requestOpen, setRequestOpen] = useState(false);
  const [requestForm, setRequestForm] = useState(emptyRequestForm);
  const [decision, setDecision] = useState<{
    request: HrLeaveRequest;
    decision: Decision;
    comment: string;
  } | null>(null);

  const [balanceOpen, setBalanceOpen] = useState(false);
  const [balanceForm, setBalanceForm] = useState(() => emptyBalanceForm(currentYear()));

  const [typeOpen, setTypeOpen] = useState(false);
  const [typeForm, setTypeForm] = useState(emptyLeaveTypeForm);

  const [holidayOpen, setHolidayOpen] = useState(false);
  const [holidayForm, setHolidayForm] = useState(emptyHolidayForm);

  const { data: employees = [] } = useGetHrEmployeesQuery(undefined, { skip: !allowed });
  const { data: leaveTypes = [] } = useGetHrLeaveTypesQuery(
    isAdmin ? { includeInactive: true } : undefined,
    { skip: !allowed },
  );
  const activeLeaveTypes = leaveTypes.filter((type) => type.isActive);

  const {
    data: requests = [],
    isLoading: loadingRequests,
    isError: requestsError,
  } = useGetHrLeaveRequestsQuery(
    {
      status: statusTab === "ALL" ? undefined : statusTab,
    },
    { skip: !allowed || tab !== "requests" },
  );

  const {
    data: balances = [],
    isLoading: loadingBalances,
    isError: balancesError,
  } = useGetHrLeaveBalancesQuery(
    { year: balanceYear ? Number(balanceYear) : undefined },
    { skip: !allowed || tab !== "balances" },
  );

  const { data: holidays = [], isLoading: loadingHolidays } = useGetHrHolidaysQuery(
    { year: holidayYear ? Number(holidayYear) : undefined },
    { skip: !allowed || tab !== "holidays" },
  );

  const [createRequest] = useCreateHrLeaveRequestMutation();
  const [decideRequest] = useDecideHrLeaveRequestMutation();
  const [cancelRequest] = useCancelHrLeaveRequestMutation();
  const [adjustBalance] = useAdjustHrBalanceMutation();
  const [createLeaveType] = useCreateHrLeaveTypeMutation();
  const [updateLeaveType] = useUpdateHrLeaveTypeMutation();
  const [createHoliday] = useCreateHrHolidayMutation();
  const [deleteHoliday] = useDeleteHrHolidayMutation();

  if (!allowed) {
    return (
      <AccessDenied
        title="Leave management is not available"
        description="Your role does not include HRMS leave records."
      />
    );
  }

  function notify(tone: "success" | "error", title: string, description?: string) {
    dispatch(pushToast({ tone, title, description }));
  }

  async function submitRequest() {
    if (!requestForm.leaveTypeId || !requestForm.startDate || !requestForm.endDate) {
      notify("error", "Missing fields", "Leave type, start date and end date are required.");
      return;
    }
    if (isAdmin && !requestForm.employeeId) {
      notify("error", "Missing employee", "Choose the employee this request is for.");
      return;
    }
    setSaving(true);
    try {
      await createRequest({
        ...(isAdmin ? { employeeId: requestForm.employeeId } : {}),
        leaveTypeId: requestForm.leaveTypeId,
        startDate: requestForm.startDate,
        endDate: requestForm.endDate,
        ...(numberOrUndefined(requestForm.days) !== undefined
          ? { days: numberOrUndefined(requestForm.days) }
          : {}),
        reason: requestForm.reason.trim() || undefined,
      }).unwrap();
      setRequestOpen(false);
      setRequestForm(emptyRequestForm());
      notify("success", "Leave request submitted", "It is now waiting for approval.");
    } catch (err) {
      notify("error", "Could not request leave", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitDecision() {
    if (!decision) return;
    setSaving(true);
    try {
      await decideRequest({
        id: decision.request.id,
        decision: decision.decision,
        comment: decision.comment.trim() || null,
      }).unwrap();
      notify(
        "success",
        decision.decision === "APPROVED" ? "Leave approved" : "Leave rejected",
        `${decision.request.employeeName} · ${decision.request.leaveTypeName}`,
      );
      setDecision(null);
    } catch (err) {
      notify("error", "Could not record decision", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitBalance() {
    const year = numberOrUndefined(balanceForm.year);
    if (!balanceForm.employeeId || !balanceForm.leaveTypeId || !year) {
      notify("error", "Missing fields", "Employee, leave type and year are required.");
      return;
    }
    setSaving(true);
    try {
      await adjustBalance({
        employeeId: balanceForm.employeeId,
        leaveTypeId: balanceForm.leaveTypeId,
        year,
        ...(numberOrUndefined(balanceForm.entitled) !== undefined
          ? { entitled: numberOrUndefined(balanceForm.entitled) }
          : {}),
        ...(numberOrUndefined(balanceForm.carriedForward) !== undefined
          ? { carriedForward: numberOrUndefined(balanceForm.carriedForward) }
          : {}),
        ...(numberOrUndefined(balanceForm.adjusted) !== undefined
          ? { adjusted: numberOrUndefined(balanceForm.adjusted) }
          : {}),
        ...(numberOrUndefined(balanceForm.used) !== undefined
          ? { used: numberOrUndefined(balanceForm.used) }
          : {}),
      }).unwrap();
      setBalanceOpen(false);
      notify("success", "Balance adjusted");
    } catch (err) {
      notify("error", "Could not adjust balance", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitLeaveType() {
    const annualQuota = numberOrUndefined(typeForm.annualQuota);
    if (!typeForm.code.trim() && !typeForm.id) {
      notify("error", "Missing fields", "Leave type code is required.");
      return;
    }
    if (!typeForm.name.trim() || annualQuota === undefined) {
      notify("error", "Missing fields", "Name and annual quota are required.");
      return;
    }
    const maxConsecutiveDays = numberOrUndefined(typeForm.maxConsecutiveDays);
    setSaving(true);
    try {
      if (typeForm.id) {
        await updateLeaveType({
          id: typeForm.id,
          data: {
            name: typeForm.name.trim(),
            annualQuota,
            carryForwardMax: numberOrUndefined(typeForm.carryForwardMax) ?? 0,
            maxConsecutiveDays: maxConsecutiveDays ?? null,
            requiresDocument: typeForm.requiresDocument,
            isPaid: typeForm.isPaid,
          },
        }).unwrap();
        notify("success", "Leave type updated");
      } else {
        await createLeaveType({
          code: typeForm.code.trim().toUpperCase(),
          name: typeForm.name.trim(),
          annualQuota,
          carryForwardMax: numberOrUndefined(typeForm.carryForwardMax) ?? 0,
          ...(maxConsecutiveDays !== undefined ? { maxConsecutiveDays } : {}),
          requiresDocument: typeForm.requiresDocument,
          isPaid: typeForm.isPaid,
        }).unwrap();
        notify("success", "Leave type created");
      }
      setTypeOpen(false);
    } catch (err) {
      notify("error", "Could not save leave type", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitHoliday() {
    if (!holidayForm.name.trim() || !holidayForm.date) {
      notify("error", "Missing fields", "Holiday name and date are required.");
      return;
    }
    setSaving(true);
    try {
      await createHoliday({
        name: holidayForm.name.trim(),
        date: holidayForm.date,
        location: holidayForm.location.trim() || "ALL",
      }).unwrap();
      setHolidayOpen(false);
      setHolidayForm(emptyHolidayForm());
      notify("success", "Holiday added");
    } catch (err) {
      notify("error", "Could not add holiday", errorText(err));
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

  const requestColumns: Column<HrLeaveRequest>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (request) => (
        <div>
          <p className="text-sm font-medium text-ink">{request.employeeName}</p>
          <p className="text-xs text-muted">{request.employeeCode}</p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Leave type",
      cell: (request) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm text-ink">{request.leaveTypeName}</span>
          <Badge tone={request.isPaid ? "success" : "neutral"}>
            {request.isPaid ? "Paid" : "Unpaid"}
          </Badge>
        </div>
      ),
    },
    {
      key: "dates",
      header: "Dates",
      cell: (request) => (
        <div>
          <p className="whitespace-nowrap text-xs font-medium text-ink">
            {formatDate(request.startDate)} → {formatDate(request.endDate)}
          </p>
          <p className="text-[11px] text-muted">{request.days} day(s)</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (request) => (
        <Badge tone={LEAVE_STATUS_TONE[request.status]} dot>
          {titleLabel(request.status)}
        </Badge>
      ),
    },
    {
      key: "approvals",
      header: "Approval trail",
      cell: (request) => (
        <div className="space-y-1">
          {request.status === "PENDING" ? (
            <p className="text-[11px] font-medium text-warning-700">
              Pending level {request.currentLevel} of {request.totalLevels}
            </p>
          ) : null}
          {request.approvals.map((approval) => (
            <div
              key={approval.id}
              className="flex flex-wrap items-center gap-1 text-[11px] text-muted"
            >
              <span className="font-semibold text-ink">L{approval.level}</span>
              <Badge
                tone={
                  approval.decision === "APPROVED"
                    ? "success"
                    : approval.decision === "REJECTED"
                      ? "danger"
                      : "warning"
                }
              >
                {titleLabel(approval.decision)}
              </Badge>
              {approval.approverName ? <span>{approval.approverName}</span> : null}
            </div>
          ))}
          {request.reason ? (
            <p className="max-w-[220px] truncate text-[11px] text-muted" title={request.reason}>
              {request.reason}
            </p>
          ) : null}
        </div>
      ),
    },
  ];

  function canDecide(request: HrLeaveRequest): boolean {
    if (!canApprove || request.status !== "PENDING") return false;
    if (isAdmin) return true;
    const current = request.approvals.find((approval) => approval.level === request.currentLevel);
    if (!current) return false;
    return current.approverId == null || current.approverId === me.id;
  }

  function canCancelRequest(request: HrLeaveRequest): boolean {
    if (request.status !== "PENDING") return false;
    return isAdmin || (request.createdById != null && request.createdById === me.id);
  }

  const requestHasActions = requests.some(
    (request) => canDecide(request) || canCancelRequest(request),
  );
  if (requestHasActions) {
    requestColumns.push({
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (request) => {
        if (request.status !== "PENDING") return <span className="text-xs text-muted">-</span>;
        const canDecideNow = canDecide(request);
        const canCancel = canCancelRequest(request);
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {canDecideNow ? (
              <>
                <Button
                  size="sm"
                  onClick={() => setDecision({ request, decision: "APPROVED", comment: "" })}
                  icon={<Check className="size-3.5" aria-hidden="true" />}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-danger-700"
                  onClick={() => setDecision({ request, decision: "REJECTED", comment: "" })}
                  icon={<X className="size-3.5" aria-hidden="true" />}
                >
                  Reject
                </Button>
              </>
            ) : null}
            {canCancel ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setConfirmState({
                    title: "Cancel this leave request?",
                    description: `${request.employeeName} · ${request.leaveTypeName} · ${formatDate(request.startDate)} → ${formatDate(request.endDate)}.`,
                    confirmLabel: "Cancel request",
                    run: async () => {
                      try {
                        await cancelRequest(request.id).unwrap();
                        notify("success", "Leave request cancelled");
                      } catch (err) {
                        notify("error", "Could not cancel request", errorText(err));
                      }
                    },
                  })
                }
              >
                Cancel
              </Button>
            ) : null}
          </div>
        );
      },
    });
  }

  const balanceColumns: Column<HrLeaveBalance>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (balance) => (
        <div>
          <p className="text-sm font-medium text-ink">{balance.employeeName}</p>
          <p className="text-xs text-muted">{balance.employeeCode}</p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Leave type",
      cell: (balance) => (
        <div className="flex items-center gap-1.5">
          <span className="text-sm text-ink">{balance.leaveTypeName}</span>
          <Badge tone="neutral">{balance.leaveTypeCode}</Badge>
        </div>
      ),
    },
    {
      key: "year",
      header: "Year",
      cell: (balance) => <span className="text-sm text-ink">{balance.year}</span>,
    },
    {
      key: "entitled",
      header: "Entitled",
      cell: (balance) => <span className="text-sm text-ink">{balance.entitled}</span>,
    },
    {
      key: "carried",
      header: "Carried fwd",
      cell: (balance) => <span className="text-sm text-ink">{balance.carriedForward}</span>,
    },
    {
      key: "adjusted",
      header: "Adjusted",
      cell: (balance) => <span className="text-sm text-ink">{balance.adjusted}</span>,
    },
    {
      key: "used",
      header: "Used",
      cell: (balance) => <span className="text-sm text-ink">{balance.used}</span>,
    },
    {
      key: "available",
      header: "Available",
      cell: (balance) => (
        <span
          className={
            balance.available > 0
              ? "text-sm font-semibold text-success-700"
              : "text-sm font-semibold text-muted"
          }
        >
          {balance.available}
        </span>
      ),
    },
  ];
  if (isAdmin) {
    balanceColumns.push({
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (balance) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setBalanceForm(balanceToForm(balance));
            setBalanceOpen(true);
          }}
        >
          Adjust
        </Button>
      ),
    });
  }

  const typeColumns: Column<HrLeaveType>[] = [
    {
      key: "name",
      header: "Leave type",
      cell: (type) => (
        <div>
          <p className="text-sm font-medium text-ink">{type.name}</p>
          <p className="text-xs text-muted">{type.code}</p>
        </div>
      ),
    },
    {
      key: "quota",
      header: "Annual quota",
      cell: (type) => <span className="text-sm text-ink">{type.annualQuota} days</span>,
    },
    {
      key: "carry",
      header: "Carry forward",
      cell: (type) => <span className="text-sm text-ink">Up to {type.carryForwardMax}</span>,
    },
    {
      key: "max",
      header: "Max consecutive",
      cell: (type) => (
        <span className="text-sm text-ink">
          {type.maxConsecutiveDays ? `${type.maxConsecutiveDays} days` : "No limit"}
        </span>
      ),
    },
    {
      key: "flags",
      header: "Policy",
      cell: (type) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={type.isPaid ? "success" : "neutral"}>
            {type.isPaid ? "Paid" : "Unpaid"}
          </Badge>
          {type.requiresDocument ? <Badge tone="warning">Document required</Badge> : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (type) => (
        <Badge tone={type.isActive ? "success" : "neutral"} dot>
          {type.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
  ];
  if (isAdmin) {
    typeColumns.push({
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (type) => (
        <div className="flex justify-end gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setTypeForm(leaveTypeToForm(type));
              setTypeOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                await updateLeaveType({ id: type.id, data: { isActive: !type.isActive } }).unwrap();
                notify(
                  "success",
                  type.isActive ? "Leave type deactivated" : "Leave type reactivated",
                );
              } catch (err) {
                notify("error", "Could not update leave type", errorText(err));
              }
            }}
          >
            {type.isActive ? "Deactivate" : "Reactivate"}
          </Button>
        </div>
      ),
    });
  }

  const holidayColumns: Column<HrHoliday>[] = [
    {
      key: "name",
      header: "Holiday",
      cell: (holiday) => <span className="text-sm font-medium text-ink">{holiday.name}</span>,
    },
    {
      key: "date",
      header: "Date",
      cell: (holiday) => (
        <span className="whitespace-nowrap text-sm text-ink">{formatDate(holiday.date)}</span>
      ),
    },
    {
      key: "location",
      header: "Location",
      cell: (holiday) => <span className="text-sm text-ink">{holiday.location}</span>,
    },
  ];
  if (isAdmin) {
    holidayColumns.push({
      key: "actions",
      header: "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (holiday) => (
        <Button
          size="sm"
          variant="outline"
          className="text-danger-700"
          onClick={() =>
            setConfirmState({
              title: `Delete ${holiday.name}?`,
              description: `${formatDate(holiday.date)} · ${holiday.location}. This cannot be undone.`,
              confirmLabel: "Delete holiday",
              run: async () => {
                try {
                  await deleteHoliday(holiday.id).unwrap();
                  notify("success", "Holiday deleted");
                } catch (err) {
                  notify("error", "Could not delete holiday", errorText(err));
                }
              },
            })
          }
        >
          Delete
        </Button>
      ),
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leave"
        eyebrow="HRMS"
        description="Requests, approval workflows, balances, policies and holiday calendars."
        actions={
          tab === "requests" && canRequest ? (
            <Button
              onClick={() => {
                setRequestForm(emptyRequestForm());
                setRequestOpen(true);
              }}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Request leave
            </Button>
          ) : tab === "balances" && isAdmin ? (
            <Button
              variant="outline"
              onClick={() => {
                setBalanceForm(emptyBalanceForm(Number(balanceYear) || currentYear()));
                setBalanceOpen(true);
              }}
              icon={<Settings2 className="size-4" aria-hidden="true" />}
            >
              Adjust balance
            </Button>
          ) : tab === "types" && isAdmin ? (
            <Button
              onClick={() => {
                setTypeForm(emptyLeaveTypeForm());
                setTypeOpen(true);
              }}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              New leave type
            </Button>
          ) : tab === "holidays" && isAdmin ? (
            <Button
              onClick={() => {
                setHolidayForm(emptyHolidayForm());
                setHolidayOpen(true);
              }}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Add holiday
            </Button>
          ) : (
            <Badge tone="brand">
              {isAdmin ? "HR admin" : canApprove ? "Approver" : "Self service"}
            </Badge>
          )
        }
      />

      <Tabs
        ariaLabel="Leave sections"
        items={[
          { id: "requests", label: "Requests" },
          { id: "balances", label: "Balances" },
          { id: "types", label: "Leave types", count: leaveTypes.length },
          { id: "holidays", label: "Holidays" },
        ]}
        value={tab}
        onChange={(value) => setTab(value as LeaveTab)}
      />

      {tab === "requests" ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 shadow-card sm:flex-row sm:items-center sm:justify-between">
            <Tabs
              ariaLabel="Filter leave requests by status"
              className="shadow-none"
              items={(
                [
                  { id: "ALL", label: "All" },
                  { id: "PENDING", label: "Pending" },
                  { id: "APPROVED", label: "Approved" },
                  { id: "REJECTED", label: "Rejected" },
                  { id: "CANCELLED", label: "Cancelled" },
                ] as Array<{ id: "ALL" | HrLeaveRequestStatus; label: string }>
              ).map((item) => ({ id: item.id, label: item.label }))}
              value={statusTab}
              onChange={(value) => setStatusTab(value as "ALL" | HrLeaveRequestStatus)}
            />
            <p className="text-xs text-muted">{requests.length} request(s) in scope</p>
          </div>
          {requestsError ? (
            <p className="rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
              Could not load leave requests.
            </p>
          ) : null}
          <DataTable
            columns={requestColumns}
            rows={requests}
            loading={loadingRequests}
            getRowId={(request) => request.id}
            emptyIcon={CalendarDays}
            emptyTitle="No leave requests"
            emptyDescription={
              canRequest
                ? "Submit a leave request to start the approval workflow."
                : "No requests match this status."
            }
          />
        </div>
      ) : null}

      {tab === "balances" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4 shadow-card">
            <div className="w-36">
              <Input
                label="Balance year"
                type="number"
                min="2000"
                max="2100"
                value={balanceYear}
                onChange={(event) => setBalanceYear(event.target.value)}
              />
            </div>
            <p className="pb-2 text-xs text-muted">
              Paid leave consumes balances; carry-forward is seeded from the previous year.
            </p>
          </div>
          {balancesError ? (
            <p className="rounded-xl border border-danger-100 bg-danger-50 px-4 py-3 text-sm text-danger-700">
              Could not load leave balances.
            </p>
          ) : null}
          <DataTable
            columns={balanceColumns}
            rows={balances}
            loading={loadingBalances}
            getRowId={(balance) => balance.id}
            emptyIcon={Wallet}
            emptyTitle="No leave balances for this year"
            emptyDescription="Balances are created when an employee requests paid leave or when an admin adjusts them."
          />
        </div>
      ) : null}

      {tab === "types" ? (
        <DataTable
          columns={typeColumns}
          rows={leaveTypes}
          getRowId={(type) => type.id}
          emptyIcon={Layers}
          emptyTitle="No leave types configured"
          emptyDescription="Create leave types such as annual leave, sick leave or unpaid leave."
        />
      ) : null}

      {tab === "holidays" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4 shadow-card">
            <div className="w-36">
              <Input
                label="Holiday year"
                type="number"
                min="2000"
                max="2100"
                value={holidayYear}
                onChange={(event) => setHolidayYear(event.target.value)}
              />
            </div>
            <p className="pb-2 text-xs text-muted">
              Holidays can be scoped to a location; ALL applies everywhere.
            </p>
          </div>
          <DataTable
            columns={holidayColumns}
            rows={holidays}
            loading={loadingHolidays}
            getRowId={(holiday) => holiday.id}
            emptyIcon={CalendarOff}
            emptyTitle="No holidays configured"
            emptyDescription="Add public holidays for the selected year."
          />
        </div>
      ) : null}

      {/* Leave request modal */}
      <Modal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title="Request leave"
        description="Leave requests follow a multi-level approval workflow and cannot overlap existing pending or approved leave."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setRequestOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitRequest}>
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
                value={requestForm.employeeId}
                options={employees
                  .filter((employee) => employee.status !== "EXITED")
                  .map((employee) => ({
                    value: employee.id,
                    label: `${employee.firstName} ${employee.lastName} · ${employee.employeeCode}`,
                  }))}
                onChange={(event) =>
                  setRequestForm({ ...requestForm, employeeId: event.target.value })
                }
              />
            </div>
          ) : null}
          <div className={isAdmin ? "" : "sm:col-span-2"}>
            <Select
              label="Leave type"
              required
              placeholder="Select leave type"
              value={requestForm.leaveTypeId}
              options={activeLeaveTypes.map((type) => ({
                value: type.id,
                label: `${type.name}${type.isPaid ? "" : " (unpaid)"}`,
              }))}
              onChange={(event) =>
                setRequestForm({ ...requestForm, leaveTypeId: event.target.value })
              }
            />
          </div>
          <Input
            label="Start date"
            type="date"
            required
            value={requestForm.startDate}
            onChange={(event) =>
              setRequestForm({
                ...requestForm,
                startDate: event.target.value,
                endDate: maxIso(requestForm.endDate, event.target.value),
              })
            }
          />
          <Input
            label="End date"
            type="date"
            required
            value={requestForm.endDate}
            min={requestForm.startDate}
            onChange={(event) => setRequestForm({ ...requestForm, endDate: event.target.value })}
          />
          <Input
            label="Days (optional)"
            type="number"
            step="0.5"
            min="0.5"
            placeholder="Computed from dates"
            value={requestForm.days}
            onChange={(event) => setRequestForm({ ...requestForm, days: event.target.value })}
          />
          <div className="sm:col-span-2">
            <Textarea
              label="Reason"
              rows={3}
              value={requestForm.reason}
              onChange={(event) => setRequestForm({ ...requestForm, reason: event.target.value })}
              placeholder="Add context for your approver"
            />
          </div>
        </div>
      </Modal>

      {/* Decision modal */}
      <Modal
        open={Boolean(decision)}
        onClose={() => setDecision(null)}
        title={decision?.decision === "APPROVED" ? "Approve leave request" : "Reject leave request"}
        description={
          decision
            ? `${decision.request.employeeName} · ${decision.request.leaveTypeName} · ${decision.request.days} day(s) · Level ${decision.request.currentLevel} of ${decision.request.totalLevels}`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDecision(null)} disabled={saving}>
              Back
            </Button>
            <Button
              loading={saving}
              variant={decision?.decision === "APPROVED" ? "primary" : "danger"}
              onClick={submitDecision}
            >
              {decision?.decision === "APPROVED" ? "Approve" : "Reject"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="rounded-xl border border-line bg-subtle px-4 py-3 text-xs text-muted">
            Final approval marks each leave date as ON_LEAVE in attendance and consumes paid leave
            balances. Intermediate approvals advance the request to the next level.
          </p>
          <Textarea
            label="Comment"
            rows={3}
            value={decision?.comment ?? ""}
            onChange={(event) =>
              setDecision((current) =>
                current ? { ...current, comment: event.target.value } : current,
              )
            }
            placeholder="Optional note recorded on the approval"
          />
        </div>
      </Modal>

      {/* Balance modal */}
      <Modal
        open={balanceOpen}
        onClose={() => setBalanceOpen(false)}
        title="Adjust leave balance"
        description="Set entitlement, carry-forward, adjustments or already used days for an employee and year."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setBalanceOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitBalance}>
              Save balance
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Employee"
            required
            placeholder="Select employee"
            value={balanceForm.employeeId}
            options={employees.map((employee) => ({
              value: employee.id,
              label: `${employee.firstName} ${employee.lastName} · ${employee.employeeCode}`,
            }))}
            onChange={(event) => setBalanceForm({ ...balanceForm, employeeId: event.target.value })}
          />
          <Select
            label="Leave type"
            required
            placeholder="Select leave type"
            value={balanceForm.leaveTypeId}
            options={leaveTypes.map((type) => ({ value: type.id, label: type.name }))}
            onChange={(event) =>
              setBalanceForm({ ...balanceForm, leaveTypeId: event.target.value })
            }
          />
          <Input
            label="Year"
            type="number"
            min="2000"
            max="2100"
            required
            value={balanceForm.year}
            onChange={(event) => setBalanceForm({ ...balanceForm, year: event.target.value })}
          />
          <Input
            label="Entitled"
            type="number"
            step="0.5"
            min="0"
            value={balanceForm.entitled}
            onChange={(event) => setBalanceForm({ ...balanceForm, entitled: event.target.value })}
          />
          <Input
            label="Carried forward"
            type="number"
            step="0.5"
            min="0"
            value={balanceForm.carriedForward}
            onChange={(event) =>
              setBalanceForm({ ...balanceForm, carriedForward: event.target.value })
            }
          />
          <Input
            label="Adjustment (+/-)"
            type="number"
            step="0.5"
            value={balanceForm.adjusted}
            onChange={(event) => setBalanceForm({ ...balanceForm, adjusted: event.target.value })}
          />
          <Input
            label="Used"
            type="number"
            step="0.5"
            min="0"
            value={balanceForm.used}
            onChange={(event) => setBalanceForm({ ...balanceForm, used: event.target.value })}
          />
        </div>
      </Modal>

      {/* Leave type modal */}
      <Modal
        open={typeOpen}
        onClose={() => setTypeOpen(false)}
        title={typeForm.id ? "Edit leave type" : "New leave type"}
        description="Leave policies define accrual quota, carry-forward, caps and document requirements."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setTypeOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitLeaveType}>
              {typeForm.id ? "Save changes" : "Create leave type"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Code"
            required
            value={typeForm.code}
            disabled={Boolean(typeForm.id)}
            onChange={(event) =>
              setTypeForm({ ...typeForm, code: event.target.value.toUpperCase() })
            }
            placeholder="ANNUAL"
          />
          <Input
            label="Name"
            required
            value={typeForm.name}
            onChange={(event) => setTypeForm({ ...typeForm, name: event.target.value })}
            placeholder="Annual leave"
          />
          <Input
            label="Annual quota (days)"
            type="number"
            step="0.5"
            min="0"
            required
            value={typeForm.annualQuota}
            onChange={(event) => setTypeForm({ ...typeForm, annualQuota: event.target.value })}
          />
          <Input
            label="Carry-forward max (days)"
            type="number"
            step="0.5"
            min="0"
            value={typeForm.carryForwardMax}
            onChange={(event) => setTypeForm({ ...typeForm, carryForwardMax: event.target.value })}
          />
          <Input
            label="Max consecutive days"
            type="number"
            min="1"
            placeholder="No limit"
            value={typeForm.maxConsecutiveDays}
            onChange={(event) =>
              setTypeForm({ ...typeForm, maxConsecutiveDays: event.target.value })
            }
          />
          <div className="flex flex-col gap-3 pt-6">
            <Checkbox
              label="Paid leave (consumes balance)"
              checked={typeForm.isPaid}
              onChange={(event) => setTypeForm({ ...typeForm, isPaid: event.target.checked })}
            />
            <Checkbox
              label="Requires supporting document"
              checked={typeForm.requiresDocument}
              onChange={(event) =>
                setTypeForm({ ...typeForm, requiresDocument: event.target.checked })
              }
            />
          </div>
        </div>
      </Modal>

      {/* Holiday modal */}
      <Modal
        open={holidayOpen}
        onClose={() => setHolidayOpen(false)}
        title="Add holiday"
        description="Holidays are defined per year and optionally per location."
        footer={
          <>
            <Button variant="outline" onClick={() => setHolidayOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={submitHoliday}>
              Add holiday
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Holiday name"
            required
            value={holidayForm.name}
            onChange={(event) => setHolidayForm({ ...holidayForm, name: event.target.value })}
            placeholder="New Year's Day"
          />
          <Input
            label="Date"
            type="date"
            required
            value={holidayForm.date}
            onChange={(event) => setHolidayForm({ ...holidayForm, date: event.target.value })}
          />
          <Input
            label="Location"
            value={holidayForm.location}
            onChange={(event) => setHolidayForm({ ...holidayForm, location: event.target.value })}
            placeholder="ALL"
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
