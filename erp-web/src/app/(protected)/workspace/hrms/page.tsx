"use client";

import {
  AlertCircle,
  CalendarDays,
  CheckSquare,
  Clock,
  FileSpreadsheet,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { EMPLOYEE_STATUS_LABEL, EMPLOYEE_STATUS_TONE, errorText } from "@/features/hrms/ui";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import { useGetHrDashboardQuery } from "@/store/api";
import type { HrEmployeeStatus } from "@/types/hrms";

export default function HrmsOverviewPage() {
  const currentUser = useCurrentUser();
  const me = currentUser.me;
  const allowed = can(me, "hrms.dashboard.view");
  const { data, isLoading, isError, error, refetch } = useGetHrDashboardQuery(undefined, {
    skip: !allowed,
  });

  if (!allowed) {
    return (
      <AccessDenied
        title="HRMS is not available"
        description="Your role does not include HRMS access. Ask a super-admin to grant an HRMS membership."
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="HRMS overview" eyebrow="HRMS" description="Loading your people data…" />
        <p className="py-10 text-center text-sm text-muted">Loading HRMS overview…</p>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-5">
        <PageHeader title="HRMS overview" eyebrow="HRMS" />
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <AlertCircle className="size-8 text-danger-600" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">Could not load the HRMS dashboard</p>
            <p className="text-xs text-muted">{errorText(error)}</p>
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const breakdownTotal = Math.max(1, data.headcount);
  const departmentTotal = Math.max(1, data.headcount);

  return (
    <div className="space-y-5">
      <PageHeader
        title="HRMS overview"
        eyebrow="HRMS"
        description="People, leave, attendance and payroll at a glance for your scope."
        actions={
          <>
            <Badge tone="brand">{currentUser.label}</Badge>
            {can(me, "hrms.employees.view") ? (
              <Link href="/workspace/hrms/employees">
                <Button
                  variant="outline"
                  icon={<UsersRound className="size-4" aria-hidden="true" />}
                >
                  People directory
                </Button>
              </Link>
            ) : null}
            {can(me, "hrms.leave.request") ? (
              <Link href="/workspace/hrms/leave">
                <Button icon={<CalendarDays className="size-4" aria-hidden="true" />}>
                  Request leave
                </Button>
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Headcount"
          value={data.headcount}
          hint={`${data.departmentCount} active departments`}
          icon={Users}
          tone="brand"
        />
        <StatCard
          label="Active employees"
          value={data.activeCount}
          hint={`${data.onProbationCount} on probation`}
          icon={UserCheck}
          tone="success"
        />
        <StatCard
          label="Pending leave"
          value={data.pendingLeaveCount}
          hint="Awaiting approval in your scope"
          icon={CalendarDays}
          tone="warning"
        />
        <StatCard
          label="Pending reviews"
          value={data.pendingRegularizationCount + data.submittedTimesheetsCount}
          hint={`${data.pendingRegularizationCount} regularizations · ${data.submittedTimesheetsCount} timesheets`}
          icon={Clock}
          tone="info"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex items-center justify-between gap-3">
            <CardTitle>Today&apos;s attendance</CardTitle>
            <Badge tone="info" dot>
              {data.todayPresent + data.todayOnLeave} accounted
            </Badge>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-line bg-subtle p-4">
              <p className="text-xs font-medium text-muted">Present / remote</p>
              <p className="mt-1.5 font-display text-3xl leading-none text-success-700">
                {data.todayPresent}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-subtle p-4">
              <p className="text-xs font-medium text-muted">On leave</p>
              <p className="mt-1.5 font-display text-3xl leading-none text-info-700">
                {data.todayOnLeave}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-subtle p-4">
              <p className="text-xs font-medium text-muted">Exited</p>
              <p className="mt-1.5 font-display text-3xl leading-none text-muted">
                {data.exitedCount}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="size-4 text-brand-600" aria-hidden="true" />
              Upcoming holidays
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {data.upcomingHolidays.length === 0 ? (
              <p className="text-sm text-muted">No upcoming holidays configured.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.upcomingHolidays.map((holiday) => (
                  <li key={holiday.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{holiday.name}</p>
                      <p className="text-xs text-muted">{holiday.location}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-brand-700">
                      {formatDate(holiday.date)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Status breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            {data.statusBreakdown.length === 0 ? (
              <p className="text-sm text-muted">No employees yet.</p>
            ) : (
              data.statusBreakdown.map((row) => (
                <div key={row.status}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <Badge tone={EMPLOYEE_STATUS_TONE[row.status]}>
                      {EMPLOYEE_STATUS_LABEL[row.status]}
                    </Badge>
                    <span className="font-semibold text-ink">{row.count}</span>
                  </div>
                  <div className="h-2 bg-[var(--chart-track)]">
                    <div
                      className="h-full bg-[var(--chart-1)]"
                      style={{ width: `${Math.round((row.count / breakdownTotal) * 100)}%` }}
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
            {data.departmentBreakdown.length === 0 ? (
              <p className="text-sm text-muted">No department data yet.</p>
            ) : (
              data.departmentBreakdown.map((row) => (
                <div key={row.departmentId ?? "unassigned"}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-ink">{row.departmentName}</span>
                    <span className="text-muted">{row.count}</span>
                  </div>
                  <div className="h-2 bg-[var(--chart-track)]">
                    <div
                      className="h-full bg-[var(--chart-2)]"
                      style={{ width: `${Math.round((row.count / departmentTotal) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-warning-600" aria-hidden="true" />
              Probation ending soon
            </CardTitle>
            <Badge tone="warning">{data.probationEndingSoon.length}</Badge>
          </CardHeader>
          <CardContent className="pt-0">
            {data.probationEndingSoon.length === 0 ? (
              <p className="text-sm text-muted">No probation periods end in the next 30 days.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.probationEndingSoon.map((employee) => (
                  <li key={employee.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link
                        href={`/workspace/hrms/employees/${employee.id}`}
                        className="truncate text-sm font-medium text-[var(--ds-accent)] hover:underline"
                      >
                        {employee.firstName} {employee.lastName}
                      </Link>
                      <p className="text-xs text-muted">{employee.employeeCode}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-warning-700">
                      {formatDate(employee.probationEndDate)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="size-4 text-brand-600" aria-hidden="true" />
              Recent hires
            </CardTitle>
            <Badge tone="brand">{data.recentHires.length}</Badge>
          </CardHeader>
          <CardContent className="pt-0">
            {data.recentHires.length === 0 ? (
              <p className="text-sm text-muted">No employees have joined yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.recentHires.map((employee) => (
                  <li key={employee.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link
                        href={`/workspace/hrms/employees/${employee.id}`}
                        className="truncate text-sm font-medium text-[var(--ds-accent)] hover:underline"
                      >
                        {employee.firstName} {employee.lastName}
                      </Link>
                      <p className="text-xs text-muted">
                        {employee.designation?.title ?? "No designation"} · {employee.employeeCode}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge tone={EMPLOYEE_STATUS_TONE[employee.status as HrEmployeeStatus]}>
                        {EMPLOYEE_STATUS_LABEL[employee.status as HrEmployeeStatus]}
                      </Badge>
                      <span className="text-[11px] text-muted">
                        {formatDate(employee.joinDate)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {can(me, "hrms.payroll.view") ||
      can(me, "hrms.leave.view") ||
      can(me, "hrms.timesheets.view") ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {can(me, "hrms.leave.view") ? (
            <Link
              href="/workspace/hrms/leave"
              className="group flex items-center gap-3 rounded-xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-line-strong"
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
                <CalendarDays className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">Leave requests</p>
                <p className="text-xs text-muted">{data.pendingLeaveCount} pending approval</p>
              </div>
            </Link>
          ) : null}
          {can(me, "hrms.timesheets.view") ? (
            <Link
              href="/workspace/hrms/timesheets"
              className="group flex items-center gap-3 rounded-xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-line-strong"
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
                <CheckSquare className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">Timesheets</p>
                <p className="text-xs text-muted">
                  {data.submittedTimesheetsCount} submitted for review
                </p>
              </div>
            </Link>
          ) : null}
          {can(me, "hrms.payroll.view") ? (
            <Link
              href="/workspace/hrms/payroll"
              className="group flex items-center gap-3 rounded-xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-line-strong"
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
                <FileSpreadsheet className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">Payroll exports</p>
                <p className="text-xs text-muted">CSV and XLSX, template driven</p>
              </div>
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
