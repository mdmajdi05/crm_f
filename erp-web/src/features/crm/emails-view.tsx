"use client";

import {
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  FilterX,
  Inbox,
  RotateCcw,
  Search,
  ShieldX,
  UserPlus,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { TableSkeleton } from "@/components/ui/skeleton";
import { AssignEmailModal, type AssignTarget } from "@/features/crm/assign-email-modal";
import { cn } from "@/lib/cn";
import {
  countActiveFilters,
  DEFAULT_PAGE_SIZE,
  DEPARTMENTS,
  EMAIL_CATEGORIES,
  EMAIL_LABELS,
  filtersFromParams,
  filtersToQuery,
} from "@/lib/crm";
import { formatDateTime, titleCase } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useBulkAssignEmailsMutation,
  useBulkLabelEmailsMutation,
  useGetEmailsPagedQuery,
  useGetTeamsQuery,
  useGetUsersQuery,
  useGetWebsitesQuery,
} from "@/store/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  clearEmailSelection,
  pushToast,
  setSelectedEmailIds,
  toggleEmailSelection,
} from "@/store/ui-slice";
import type { Email, EmailCategory, EmailLabel, LeadStatus, Me, Team, User } from "@/types/api";

const categoryTone: Record<EmailCategory, BadgeTone> = {
  LEAD: "brand",
  ENQUIRY: "info",
  UNCLASSIFIED: "neutral",
};

const labelTone: Record<EmailLabel, BadgeTone> = {
  VALID: "success",
  SPAM: "danger",
  UNREVIEWED: "neutral",
};

const leadTone: Record<LeadStatus, BadgeTone> = {
  NEW: "info",
  CONTACTED: "brand",
  QUOTED: "warning",
  WON: "success",
  LOST: "danger",
};

function assigneeOptions(me: Me, users: User[], teams: Team[]) {
  const allTeams = can(me, "crm.teams.manage");
  return users
    .filter((user) => {
      if (user.status !== "ACTIVE") return false;
      if (!user.modules.includes("CRM")) return false;
      if (allTeams) return true;
      return user.teamId === me.teamId;
    })
    .map((user) => ({
      value: user.id,
      label: `${user.name} · ${teams.find((team) => team.id === user.teamId)?.name ?? "No team"}`,
    }));
}

export function EmailsView() {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = filtersFromParams(searchParams);
  // Filtering, search and pagination run on the API so totals and search cover
  // every email in scope, not just the first page of results.
  const {
    data: pageData,
    isLoading: loading,
    isError,
  } = useGetEmailsPagedQuery({
    websiteId: filters.websiteId,
    category: filters.category,
    department: filters.department,
    label: filters.label,
    teamId: filters.teamId,
    assigneeId: filters.assigneeId,
    q: filters.q,
    from: filters.from,
    to: filters.to,
    page: filters.page,
    limit: filters.pageSize,
  });
  const { data: teams = [] } = useGetTeamsQuery();
  const { data: users = [] } = useGetUsersQuery({ module: "CRM" });
  const { data: websites = [] } = useGetWebsitesQuery();
  const [bulkLabelEmails] = useBulkLabelEmailsMutation();
  const [bulkAssignEmails] = useBulkAssignEmailsMutation();
  const [queryDraft, setQueryDraft] = useState(searchParams.get("q") ?? "");
  const [assignOpen, setAssignOpen] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const selectedIds = useAppSelector((state) => state.ui.selectedEmailIds);
  const selectedSet = new Set(selectedIds);
  const me = currentUser.me;
  const pageEmails = pageData?.items ?? [];
  const pageMeta = pageData?.meta ?? {
    page: filters.page ?? 1,
    limit: filters.pageSize ?? DEFAULT_PAGE_SIZE,
    total: 0,
    totalPages: 1,
  };

  if (!can(me, "crm.emails.view")) {
    return (
      <AccessDenied
        title="Inbox is not available"
        description="Your role does not include CRM email access. Ask a super-admin for a CRM grant."
      />
    );
  }

  const activeFilters = countActiveFilters(filters);
  const canLabel = can(me, "crm.emails.label");
  const canAssign = can(me, "crm.emails.assign");
  const isAdmin = can(me, "crm.teams.manage");
  const pageIds = pageEmails.map((email) => email.id);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedSet.has(id));

  function replace(patch: Partial<typeof filters>, resetPage = true) {
    const next = { ...filters, ...patch, ...(resetPage ? { page: 1 } : {}) };
    const params = filtersToQuery(next);
    router.replace(`/workspace/crm/emails${params ? `?${params}` : ""}`, { scroll: false });
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    replace({ q: queryDraft.trim() || undefined });
  }

  function toggleAll() {
    if (allSelected) {
      dispatch(setSelectedEmailIds(selectedIds.filter((id) => !pageIds.includes(id))));
    } else {
      dispatch(setSelectedEmailIds([...new Set([...selectedIds, ...pageIds])]));
    }
  }

  async function applyLabel(label: EmailLabel) {
    try {
      await bulkLabelEmails({ ids: selectedIds, label }).unwrap();
      dispatch(clearEmailSelection());
      dispatch(
        pushToast({
          tone: label === "SPAM" ? "info" : "success",
          title:
            label === "UNREVIEWED"
              ? "Label reset on selected emails"
              : `${selectedIds.length} email${selectedIds.length === 1 ? "" : "s"} marked ${label.toLowerCase()}`,
          description: "Selected emails were updated.",
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not update email labels",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function assign(target: AssignTarget) {
    setAssigning(true);
    try {
      await bulkAssignEmails({
        ids: selectedIds,
        teamId: target.teamId,
        assigneeId: target.assigneeId,
      }).unwrap();
      setAssignOpen(false);
      dispatch(clearEmailSelection());
      dispatch(
        pushToast({
          tone: "success",
          title: `Assigned to ${target.label}`,
          description: `${selectedIds.length} email${selectedIds.length === 1 ? "" : "s"} updated.`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not assign emails",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setAssigning(false);
    }
  }

  function clearAll() {
    setQueryDraft("");
    router.replace("/workspace/crm/emails", { scroll: false });
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Emails"
        description="Filters live in the URL, so a view can be bookmarked and shared."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="brand">{currentUser.label}</Badge>
            <span className="text-xs text-muted">
              {pageMeta.total} email{pageMeta.total === 1 ? "" : "s"} match
            </span>
          </div>
        }
      />

      <section className="rounded-xl border border-line bg-surface p-4 shadow-card">
        <div className="grid gap-3 lg:grid-cols-12">
          <form onSubmit={submitSearch} className="lg:col-span-4">
            <Input
              placeholder="Search subject, sender or preview"
              aria-label="Search emails"
              value={queryDraft}
              onChange={(event) => setQueryDraft(event.target.value)}
              leftIcon={<Search className="size-4" aria-hidden="true" />}
              rightSlot={
                <Button type="submit" variant="ghost" size="icon" aria-label="Apply search">
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              }
            />
          </form>
          <div className="lg:col-span-2">
            <Select
              aria-label="Filter by website"
              placeholder="All websites"
              options={websites.map((website) => ({ value: website.id, label: website.domain }))}
              value={filters.websiteId ?? ""}
              onChange={(event) => replace({ websiteId: event.target.value || undefined })}
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="Filter by category"
              placeholder="All categories"
              options={EMAIL_CATEGORIES.map((value) => ({ value, label: titleCase(value) }))}
              value={filters.category ?? ""}
              onChange={(event) =>
                replace({
                  category: (event.target.value || undefined) as EmailCategory | undefined,
                })
              }
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="Filter by department"
              placeholder="Sales and purchase"
              options={DEPARTMENTS.map((value) => ({ value, label: titleCase(value) }))}
              value={filters.department ?? ""}
              onChange={(event) =>
                replace({
                  department: (event.target.value || undefined) as "SALES" | "PURCHASE" | undefined,
                })
              }
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              aria-label="Filter by label"
              placeholder="All labels"
              options={EMAIL_LABELS.map((value) => ({ value, label: titleCase(value) }))}
              value={filters.label ?? ""}
              onChange={(event) =>
                replace({ label: (event.target.value || undefined) as EmailLabel | undefined })
              }
            />
          </div>

          {isAdmin ? (
            <div className="lg:col-span-3">
              <Select
                aria-label="Filter by team"
                placeholder="All teams"
                options={teams.map((team) => ({ value: team.id, label: team.name }))}
                value={filters.teamId ?? ""}
                onChange={(event) => replace({ teamId: event.target.value || undefined })}
              />
            </div>
          ) : null}
          <div className={isAdmin ? "lg:col-span-3" : "lg:col-span-4"}>
            <Select
              aria-label="Filter by assignee"
              placeholder="All assignees"
              options={assigneeOptions(me, users, teams)}
              value={filters.assigneeId ?? ""}
              onChange={(event) => replace({ assigneeId: event.target.value || undefined })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5 lg:col-span-4">
            <label className="text-xs font-semibold text-ink">
              From
              <input
                type="date"
                value={filters.from ?? ""}
                onChange={(event) => replace({ from: event.target.value || undefined })}
                className="mt-1.5 h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink shadow-xs transition focus:border-[var(--ds-accent)] focus:outline-none focus:ring-4 focus:ring-[var(--ds-accent-soft)]"
              />
            </label>
            <label className="text-xs font-semibold text-ink">
              To
              <input
                type="date"
                value={filters.to ?? ""}
                onChange={(event) => replace({ to: event.target.value || undefined })}
                className="mt-1.5 h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink shadow-xs transition focus:border-[var(--ds-accent)] focus:outline-none focus:ring-4 focus:ring-[var(--ds-accent-soft)]"
              />
            </label>
          </div>
          <div className="flex items-end lg:col-span-2">
            <Button
              variant="ghost"
              className="w-full"
              onClick={clearAll}
              disabled={activeFilters === 0 && !queryDraft}
              icon={<FilterX className="size-4" aria-hidden="true" />}
            >
              Clear
            </Button>
          </div>
        </div>
        {activeFilters > 0 ? (
          <p className="mt-3 px-1 text-[11px] leading-relaxed text-muted">
            {activeFilters} filter{activeFilters === 1 ? "" : "s"} active. The URL updates as you
            change them.
          </p>
        ) : null}
      </section>

      {selectedIds.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="px-1.5 text-sm font-semibold text-[var(--ds-accent)]">
            {selectedIds.length} selected
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={!canLabel}
              onClick={() => applyLabel("VALID")}
              icon={<CheckCircle2 className="size-4" aria-hidden="true" />}
            >
              Mark valid
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canLabel}
              onClick={() => applyLabel("SPAM")}
              icon={<ShieldX className="size-4" aria-hidden="true" />}
            >
              Mark spam
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!canLabel}
              onClick={() => applyLabel("UNREVIEWED")}
              icon={<RotateCcw className="size-4" aria-hidden="true" />}
            >
              Reset label
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!canAssign}
              onClick={() => setAssignOpen(true)}
              icon={<UserPlus className="size-4" aria-hidden="true" />}
            >
              Assign
            </Button>
            <Button size="sm" variant="ghost" onClick={() => dispatch(clearEmailSelection())}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        {loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : isError ? (
          <EmptyState
            icon={Inbox}
            title="Could not load emails"
            description="Check your connection or CRM access and try again."
          />
        ) : pageIds.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="No emails match these filters"
            description="Try widening the date range, clearing the label filter, or searching again."
            action={
              <Button variant="outline" onClick={clearAll}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="scrollbar-thin overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <caption className="sr-only">CRM inbox</caption>
                <thead className="border-b border-line bg-subtle/70">
                  <tr>
                    <th scope="col" className="w-10 px-3.5 py-3.5">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleAll}
                        aria-label="Select all emails on this page"
                        className="size-4 rounded border-line-strong accent-brand-600"
                      />
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-xs font-semibold text-muted">
                      Email
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-xs font-semibold text-muted">
                      Category
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-xs font-semibold text-muted">
                      Website
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-xs font-semibold text-muted">
                      Received
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-xs font-semibold text-muted">
                      Owner
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-xs font-semibold text-muted">
                      Label
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-xs font-semibold text-muted">
                      Lead
                    </th>
                    <th scope="col" className="w-8 px-2 py-3.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/80">
                  {pageEmails.map((email) => (
                    <EmailRow
                      key={email.id}
                      email={email}
                      selected={selectedSet.has(email.id)}
                      onToggle={() => dispatch(toggleEmailSelection(email.id))}
                      onOpen={() => router.push(`/workspace/crm/emails/${email.id}`)}
                      users={users}
                      teams={teams}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={pageMeta.page}
              totalPages={pageMeta.totalPages}
              total={pageMeta.total}
              pageSize={pageMeta.limit}
              onPageChange={(page) => replace({ page }, false)}
              label="emails"
            />
          </>
        )}
      </div>

      <p className="flex items-start gap-2.5 rounded-xl border border-dashed border-line bg-surface/60 px-4 py-3 text-xs leading-relaxed text-muted">
        <span
          className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--ds-accent)]"
          aria-hidden="true"
        />
        Valid and spam rows use an icon and text label, so colour is never the only signal. Selected
        rows get a visible ring.
      </p>

      <AssignEmailModal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        onAssign={assign}
        me={me}
        count={selectedIds.length}
        loading={assigning}
      />
    </div>
  );
}

function EmailRow({
  email,
  selected,
  onToggle,
  onOpen,
  users,
  teams,
}: {
  email: Email;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  users: User[];
  teams: Team[];
}) {
  const LabelIcon =
    email.label === "VALID" ? CheckCircle2 : email.label === "SPAM" ? ShieldX : CircleDashed;
  const labelIconTone =
    email.label === "VALID"
      ? "text-success-600"
      : email.label === "SPAM"
        ? "text-danger-600"
        : "text-muted";
  const assignee = users.find((user) => user.id === email.assigneeId);
  const teamLabel = teams.find((team) => team.id === email.teamId)?.name ?? "Unassigned";
  const rowEdge =
    email.label === "VALID"
      ? "border-l-success-600"
      : email.label === "SPAM"
        ? "border-l-danger-600"
        : "border-l-transparent";

  return (
    <tr
      data-label={email.label}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("input, a, button")) return;
        onOpen();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      tabIndex={0}
      className={cn(
        "cursor-pointer border-l-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ds-focus)]",
        rowEdge,
        selected
          ? "bg-[var(--ds-accent-soft)] shadow-[inset_0_0_0_1px_var(--ds-accent)]"
          : "hover:bg-subtle/70",
      )}
    >
      <td className="px-3 py-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          aria-label={`Select email: ${email.subject}`}
          className="size-4 rounded border-line-strong accent-[var(--ds-accent)]"
        />
      </td>
      <td className="max-w-md px-3 py-3">
        <div className="flex items-start gap-2">
          <LabelIcon className={cn("mt-0.5 size-4 shrink-0", labelIconTone)} aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{email.subject}</p>
            <p className="truncate text-xs text-muted">
              {email.fromName} · {email.fromEmail}
            </p>
            <p className="mt-0.5 line-clamp-1 text-xs text-muted">{email.preview}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-3">
        <Badge tone={categoryTone[email.category]}>{titleCase(email.category)}</Badge>
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-xs text-muted">{email.websiteDomain}</td>
      <td className="whitespace-nowrap px-3 py-3 text-xs text-muted">
        {formatDateTime(email.receivedAt)}
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center gap-1.5">
          <Avatar name={assignee?.name ?? "Unassigned"} size="xs" />
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-ink">
              {assignee?.name ?? "Unassigned"}
            </p>
            <p className="truncate text-[11px] text-muted">{teamLabel}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-3">
        <Badge tone={labelTone[email.label]} dot>
          {titleCase(email.label)}
        </Badge>
      </td>
      <td className="px-3 py-3">
        {email.leadStatus ? (
          <Badge tone={leadTone[email.leadStatus]}>{email.leadStatus}</Badge>
        ) : (
          <span className="text-xs text-muted">—</span>
        )}
      </td>
      <td className="px-2 py-3">
        <ChevronRight className="size-4 text-muted" aria-hidden="true" />
      </td>
    </tr>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
