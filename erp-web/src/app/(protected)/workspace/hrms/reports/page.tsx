"use client";

import {
  AlertCircle,
  BarChart3,
  CalendarDays,
  CheckSquare,
  Clock,
  RefreshCw,
  Users,
} from "lucide-react";
import { useState } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import {
  ATTENDANCE_STATUS_LABEL,
  ATTENDANCE_STATUS_TONE,
  EMPLOYEE_STATUS_LABEL,
  EMPLOYEE_STATUS_TONE,
  errorText,
  LEAVE_STATUS_TONE,
  TIMESHEET_STATUS_TONE,
  titleLabel,
  todayIso,
} from "@/features/hrms/ui";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import { useGetHrReportSummaryQuery } from "@/store/api";
import type { HrEmployeeStatus, HrLeaveRequestStatus, HrTimesheetStatus } from "@/types/hrms";

function monthStartIso(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export default function HrmsReportsPage() {
  const currentUser = useCurrentUser();
  const me = currentUser.me;
  const allowed = can(me, "hrms.reports.view");

  const [from, setFrom] = useState(monthStartIso);
  const [to, setTo] = useState(todayIso);

  const { data, isLoading, isError, error, refetch, isFetching } = useGetHrReportSummaryQuery(
    { from: from || undefined, to: to || undefined },
    { skip: !allowed },
  );

  if (!allowed) {
    return (
      <AccessDenied
        title="Reports are not available"
        description="HRMS reports are available to HR admins and team leaders."
      />
    );
  }

  function resetRange() {
    setFrom(monthStartIso());
    setTo(todayIso());
  }

  const statusTotal = Math.max(
    1,
    (data?.statusBreakdown ?? []).reduce((sum, row) => sum + row.count, 0),
  );
  const departmentTotal = Math.max(
    1,
    (data?.departmentHeadcount ?? []).reduce((sum, row) => sum + row.count, 0),
  );
  const attendanceTotal = (data?.attendanceBreakdown ?? []).reduce(
    (sum, row) => sum + row.count,
    0,
  );
  const leaveRequests = (data?.leaveBreakdown ?? []).reduce((sum, row) => sum + row.count, 0);
  const leaveDays = (data?.leaveBreakdown ?? []).reduce((sum, row) => sum + row.days, 0);
  const timesheetCount = (data?.timesheetBreakdown ?? []).reduce((sum, row) => sum + row.count, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="HR reports"
        eyebrow="HRMS"
        description={
          data
            ? `Attendance, leave, timesheet and workforce summary for ${formatDate(data.from)} → ${formatDate(data.to)}.`
            : "Attendance, leave, timesheet and workforce summary for a selected date range."
        }
        actions={
          <Badge tone="brand">
            {data ? `${formatDate(data.from)} → ${formatDate(data.to)}` : "Summary"}
          </Badge>
        }
      />

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-3 shadow-card">
        <div className="w-44">
          <Input
            label="From"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="w-44">
          <Input
            label="To"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
        <Button
          variant="outline"
          onClick={resetRange}
          icon={<RefreshCw className="size-4" aria-hidden="true" />}
        >
          This month
        </Button>
        <Button
          variant="ghost"
          loading={isFetching}
          onClick={() => refetch()}
          icon={<RefreshCw className="size-4" aria-hidden="true" />}
        >
          Refresh
        </Button>
      </div>

      {isLoading ? <p className="py-10 text-center text-sm text-muted">Loading reports…</p> : null}

      {isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <AlertCircle className="size-8 text-danger-600" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">Could not load the report summary</p>
            <p className="text-xs text-muted">{errorText(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Pending leave"
              value={data.pendingLeaves}
              hint="Requests awaiting approval"
              icon={CalendarDays}
              tone="warning"
            />
            <StatCard
              label="Attendance records"
              value={attendanceTotal}
              hint="Recorded in the selected period"
              icon={Clock}
              tone="brand"
            />
            <StatCard
              label="Leave requests"
              value={leaveRequests}
              hint={`${leaveDays} total day(s) requested`}
              icon={Users}
              tone="info"
            />
            <StatCard
              label="Timesheets"
              value={timesheetCount}
              hint="Weeks starting in the period"
              icon={CheckSquare}
              tone="success"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Workforce status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                {data.statusBreakdown.length === 0 ? (
                  <p className="text-sm text-muted">No employee records in scope.</p>
                ) : (
                  data.statusBreakdown.map((row) => (
                    <div key={row.status}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <Badge tone={EMPLOYEE_STATUS_TONE[row.status as HrEmployeeStatus]}>
                          {EMPLOYEE_STATUS_LABEL[row.status as HrEmployeeStatus]}
                        </Badge>
                        <span className="font-semibold text-ink">{row.count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-subtle">
                        <div
                          className="h-full bg-brand-500"
                          style={{ width: `${Math.round((row.count / statusTotal) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Department headcount</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                {data.departmentHeadcount.length === 0 ? (
                  <p className="text-sm text-muted">No department data available.</p>
                ) : (
                  data.departmentHeadcount.map((row) => (
                    <div key={row.departmentId ?? "unassigned"}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-ink">{row.departmentName}</span>
                        <span className="text-muted">{row.count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-subtle">
                        <div
                          className="h-full bg-brand-500"
                          style={{ width: `${Math.round((row.count / departmentTotal) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Attendance breakdown</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                {data.attendanceBreakdown.length === 0 ? (
                  <p className="text-sm text-muted">No attendance recorded in this period.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {data.attendanceBreakdown.map((row) => (
                      <li
                        key={row.status}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <Badge tone={ATTENDANCE_STATUS_TONE[row.status]}>
                          {ATTENDANCE_STATUS_LABEL[row.status]}
                        </Badge>
                        <span className="text-sm font-semibold text-ink">{row.count}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Leave breakdown</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                {data.leaveBreakdown.length === 0 ? (
                  <p className="text-sm text-muted">No leave requests in this period.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {data.leaveBreakdown.map((row) => (
                      <li
                        key={row.status}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <Badge tone={LEAVE_STATUS_TONE[row.status as HrLeaveRequestStatus]}>
                          {titleLabel(row.status)}
                        </Badge>
                        <span className="text-right text-xs text-muted">
                          <span className="block text-sm font-semibold text-ink">{row.count}</span>
                          {row.days} day(s)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex items-center justify-between gap-2">
                <CardTitle>Timesheet breakdown</CardTitle>
                <BarChart3 className="size-4 text-brand-600" aria-hidden="true" />
              </CardHeader>
              <CardContent className="pt-0">
                {data.timesheetBreakdown.length === 0 ? (
                  <p className="text-sm text-muted">No timesheets in this period.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {data.timesheetBreakdown.map((row) => (
                      <li
                        key={row.status}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <Badge tone={TIMESHEET_STATUS_TONE[row.status as HrTimesheetStatus]}>
                          {titleLabel(row.status)}
                        </Badge>
                        <span className="text-sm font-semibold text-ink">{row.count}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <p className="text-xs text-muted">
            Need payroll-ready data?{" "}
            <a
              href="/workspace/hrms/payroll"
              className="font-semibold text-brand-700 hover:underline"
            >
              Open payroll exports
            </a>{" "}
            to generate CSV or XLSX files for the selected period.
          </p>
        </>
      ) : null}
    </div>
  );
}
