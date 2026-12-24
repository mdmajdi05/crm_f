"use client";

import {
  CalendarDays,
  CheckCircle2,
  CircleCheck,
  FilterX,
  Inbox,
  Mail,
  ShieldAlert,
  Target,
  Users,
} from "lucide-react";
import { useState } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { BarList, ChartCard, DonutChart, LineChart } from "@/components/ui/charts";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { LEAD_STATUSES } from "@/lib/crm";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import { useGetDashboardQuery, useGetWebsitesQuery } from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Department } from "@/types/api";

type DepartmentFilter = "ALL" | Department;

export default function CrmDashboardPage() {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const [websiteId, setWebsiteId] = useState("");
  const [department, setDepartment] = useState<DepartmentFilter>("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const canView = can(currentUser.me, "crm.dashboard.view");
  // The server applies role scope and filters to every email, so totals stay
  // right beyond the first page of inbox results.
  const {
    data: dashboardData,
    isLoading: dashboardLoading,
    isError,
  } = useGetDashboardQuery(
    {
      websiteId: websiteId || undefined,
      department: department === "ALL" ? undefined : department,
      from: from || undefined,
      to: to || undefined,
    },
    { skip: !canView },
  );
  const { data: websites = [], isLoading: websitesLoading } = useGetWebsitesQuery(undefined, {
    skip: !can(currentUser.me, "cms.access"),
  });
  const loading = dashboardLoading || websitesLoading;

  if (!canView) {
    return (
      <AccessDenied
        title="Dashboard is not available"
        description="Members work from their inbox and tasks. Team leaders and CRM admins can open the dashboard."
      />
    );
  }

  const stats = {
    totalLeads: dashboardData?.totalLeads ?? 0,
    totalEnquiries: dashboardData?.totalEnquiries ?? 0,
    totalTeams: dashboardData?.teams.total ?? 0,
    unassignedEmails: dashboardData?.unassigned ?? 0,
    valid: dashboardData?.valid ?? 0,
    spam: dashboardData?.spam ?? 0,
    openTasks: dashboardData?.openTasks ?? 0,
  };
  const dashboard = {
    stats,
    perDay: dashboardData?.daily ?? [],
    byStatus: LEAD_STATUSES.map((status) => ({
      key: status,
      label: status.charAt(0) + status.slice(1).toLowerCase(),
      count: dashboardData?.leadsByStatus?.[status] ?? 0,
    })),
    perWebsite: (dashboardData?.byWebsite ?? []).map((item) => ({
      key: item.websiteId,
      label: item.domain,
      count: item.leads + item.enquiries,
    })),
  };
  const emailsInView = stats.totalLeads + stats.totalEnquiries;
  const activeFilters = Boolean(websiteId || department !== "ALL" || from || to);

  function reset() {
    setWebsiteId("");
    setDepartment("ALL");
    setFrom("");
    setTo("");
    dispatch(pushToast({ tone: "info", title: "Dashboard filters cleared" }));
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="CRM dashboard"
        description="Every number is already limited to your role and team scope."
        actions={
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
            <CalendarDays className="size-3.5 text-[var(--ds-accent)]" aria-hidden="true" />
            Last 14 days
          </span>
        }
      />

      <section
        aria-label="Dashboard filters"
        className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-card xl:flex-row xl:items-end"
      >
        <div className="xl:w-64">
          <Select
            aria-label="Filter by website"
            placeholder="All websites"
            options={websites.map((website) => ({ value: website.id, label: website.domain }))}
            value={websiteId}
            onChange={(event) => setWebsiteId(event.target.value)}
          />
        </div>
        <Tabs
          ariaLabel="Department filter"
          className="shadow-none"
          items={[
            { id: "ALL", label: "All" },
            { id: "SALES", label: "Sales" },
            { id: "PURCHASE", label: "Purchase" },
          ]}
          value={department}
          onChange={(value) => setDepartment(value as DepartmentFilter)}
        />
        <div className="grid flex-1 grid-cols-2 gap-2.5 sm:max-w-xs">
          <label className="text-xs font-semibold text-ink">
            From
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink shadow-xs transition focus:border-[var(--ds-accent)] focus:outline-none focus:ring-4 focus:ring-[var(--ds-accent-soft)]"
            />
          </label>
          <label className="text-xs font-semibold text-ink">
            To
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink shadow-xs transition focus:border-[var(--ds-accent)] focus:outline-none focus:ring-4 focus:ring-[var(--ds-accent-soft)]"
            />
          </label>
        </div>
        {activeFilters ? (
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-muted transition-colors hover:bg-subtle hover:text-ink"
          >
            <FilterX className="size-3.5" aria-hidden="true" />
            Reset
          </button>
        ) : null}
        <p className="self-center text-xs text-muted xl:ml-auto">
          {emailsInView} classified email{emailsInView === 1 ? "" : "s"} in view
        </p>
      </section>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load the dashboard. Check your connection and try again.
        </p>
      ) : null}

      {loading ? (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            {["a", "b", "c", "d", "e", "f", "g"].map((key) => (
              <CardSkeleton key={key} />
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface p-6 lg:col-span-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="mt-4 h-56 w-full rounded-xl" />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total leads"
              value={dashboard.stats.totalLeads}
              hint="Classified as LEAD"
              icon={Target}
              tone="brand"
            />
            <StatCard
              label="Total enquiries"
              value={dashboard.stats.totalEnquiries}
              hint="Classified as ENQUIRY"
              icon={Mail}
              tone="info"
            />
            <StatCard
              label="Teams"
              value={dashboard.stats.totalTeams}
              hint="Your active teams"
              icon={Users}
              tone="success"
            />
            <StatCard
              label="Unassigned"
              value={dashboard.stats.unassignedEmails}
              hint="Waiting for triage"
              icon={Inbox}
              tone="warning"
            />
            <StatCard
              label="Valid"
              value={dashboard.stats.valid}
              hint="Marked valid"
              icon={CircleCheck}
              tone="success"
            />
            <StatCard
              label="Spam"
              value={dashboard.stats.spam}
              hint="Marked spam"
              icon={ShieldAlert}
              tone="danger"
            />
            <StatCard
              label="Open tasks"
              value={dashboard.stats.openTasks}
              hint="To do or in progress"
              icon={CheckCircle2}
              tone="brand"
            />
            <div className="flex flex-col rounded-xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-muted">Scoped view</p>
                <span className="size-2 rounded-full bg-[var(--ds-accent)]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl leading-tight text-ink">
                {currentUser.label}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {emailsInView} classified email{emailsInView === 1 ? "" : "s"} ·{" "}
                {dashboard.perWebsite.length} websites
              </p>
              <p className="mt-auto pt-4 text-[11px] leading-relaxed text-muted">
                Counts and dates come from the CRM API for your scope.
              </p>
            </div>
          </div>

          {emailsInView === 0 && stats.spam === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No emails in your scope yet"
              description="When emails are assigned to you they will feed this dashboard."
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              <ChartCard
                title="Leads and enquiries per day"
                description="Inbound volume across the filtered websites."
                className="lg:col-span-2"
              >
                <LineChart data={dashboard.perDay} />
              </ChartCard>
              <ChartCard
                title="Leads by status"
                description="Lead pipeline for the current filter."
                action={<span className="text-xs text-muted">{emailsInView} emails</span>}
              >
                <DonutChart data={dashboard.byStatus} centerLabel="emails" />
              </ChartCard>
              <ChartCard
                title="Volume per website"
                description="All classified and unclassified inbound mail."
                action={<span className="text-xs text-muted">{websites.length} websites</span>}
              >
                <BarList data={dashboard.perWebsite} />
              </ChartCard>
            </div>
          )}
        </>
      )}
    </div>
  );
}
