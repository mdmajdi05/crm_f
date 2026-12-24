import type {
  DashboardPoint,
  DashboardResponse,
  DashboardSlice,
  Department,
  Email,
  EmailCategory,
  EmailFilters,
  EmailLabel,
  LeadStatus,
  Me,
  Paged,
  Task,
  Team,
  Website,
} from "@/types/api";
import { can } from "./permissions";

export const DEFAULT_PAGE_SIZE = 8;

export const EMAIL_CATEGORIES: EmailCategory[] = ["LEAD", "ENQUIRY", "UNCLASSIFIED"];
export const EMAIL_LABELS: EmailLabel[] = ["VALID", "SPAM", "UNREVIEWED"];
export const DEPARTMENTS: Department[] = ["SALES", "PURCHASE"];
export const LEAD_STATUSES: LeadStatus[] = ["NEW", "CONTACTED", "QUOTED", "WON", "LOST"];

export function scopeEmails(emails: Email[], me: Me): Email[] {
  if (can(me, "crm.teams.manage")) return emails;
  if (can(me, "crm.emails.assign")) {
    return emails.filter((email) => email.teamId === me.teamId);
  }
  if (can(me, "crm.emails.view")) {
    return emails.filter((email) => email.assigneeId === me.id);
  }
  return [];
}

export function scopeTasks(tasks: Task[], me: Me): Task[] {
  // Team managers (CRM admins and super-admins) see every task.
  if (can(me, "crm.teams.manage")) return tasks;
  // Team leaders have `crm.tasks.manage` too, but only for their own team's tasks
  // and tasks assigned directly to them.
  if (can(me, "crm.emails.assign")) {
    return tasks.filter((task) => task.teamId === me.teamId || task.assigneeId === me.id);
  }
  if (can(me, "crm.tasks.view")) {
    return tasks.filter((task) => task.assigneeId === me.id);
  }
  return [];
}

export function canViewEmail(me: Me, email: Email): boolean {
  return scopeEmails([email], me).length === 1;
}

export function filterEmails(emails: Email[], filters: EmailFilters): Email[] {
  const query = filters.q?.trim().toLowerCase();
  const from = filters.from ? new Date(`${filters.from}T00:00:00.000Z`).getTime() : undefined;
  const to = filters.to ? new Date(`${filters.to}T23:59:59.999Z`).getTime() : undefined;

  return emails.filter((email) => {
    if (filters.websiteId && email.websiteId !== filters.websiteId) return false;
    if (filters.category && email.category !== filters.category) return false;
    if (filters.department && email.department !== filters.department) return false;
    if (filters.label && email.label !== filters.label) return false;
    if (filters.teamId && email.teamId !== filters.teamId) return false;
    if (filters.assigneeId && email.assigneeId !== filters.assigneeId) return false;
    const received = new Date(email.receivedAt).getTime();
    if (from !== undefined && received < from) return false;
    if (to !== undefined && received > to) return false;
    if (query) {
      const haystack = `${email.subject} ${email.fromName} ${email.fromEmail} ${email.preview}`;
      if (!haystack.toLowerCase().includes(query)) return false;
    }
    return true;
  });
}

export function paginateEmails(emails: Email[], filters: EmailFilters): Paged<Email> {
  const pageSize = filters.pageSize ?? DEFAULT_PAGE_SIZE;
  const sorted = [...emails].sort(
    (a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime(),
  );
  const page = Math.max(1, filters.page ?? 1);
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: sorted.slice(start, start + pageSize),
    meta: { page: safePage, pageSize, total, totalPages },
  };
}

type SearchParamsLike = { get(key: string): string | null };

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

export function filtersFromParams(params: SearchParamsLike): EmailFilters {
  const pageValue = Number(params.get("page") ?? "1");
  const pageSizeValue = Number(params.get("pageSize") ?? DEFAULT_PAGE_SIZE);
  return {
    websiteId: params.get("websiteId") ?? undefined,
    category: oneOf(params.get("category"), EMAIL_CATEGORIES),
    department: oneOf(params.get("department"), DEPARTMENTS),
    label: oneOf(params.get("label"), EMAIL_LABELS),
    teamId: params.get("teamId") ?? undefined,
    assigneeId: params.get("assigneeId") ?? undefined,
    q: params.get("q") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    page: Number.isFinite(pageValue) && pageValue > 0 ? pageValue : 1,
    pageSize:
      Number.isFinite(pageSizeValue) && pageSizeValue > 0 && pageSizeValue <= 50
        ? pageSizeValue
        : DEFAULT_PAGE_SIZE,
  };
}

export function filtersToQuery(filters: EmailFilters): string {
  const params = new URLSearchParams();
  for (const key of [
    "websiteId",
    "category",
    "department",
    "label",
    "teamId",
    "assigneeId",
    "q",
    "from",
    "to",
  ] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize && filters.pageSize !== DEFAULT_PAGE_SIZE) {
    params.set("pageSize", String(filters.pageSize));
  }
  return params.toString();
}

export function countActiveFilters(filters: EmailFilters): number {
  return [
    filters.websiteId,
    filters.category,
    filters.department,
    filters.label,
    filters.teamId,
    filters.assigneeId,
    filters.q,
    filters.from,
    filters.to,
  ].filter(Boolean).length;
}

export function emptyFilters(): EmailFilters {
  return { page: 1, pageSize: DEFAULT_PAGE_SIZE };
}

function dayKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function buildDashboard(
  emails: Email[],
  teams: Team[],
  tasks: Task[],
  websites: Website[],
): DashboardResponse {
  const leads = emails.filter((email) => email.category === "LEAD");
  const enquiries = emails.filter((email) => email.category === "ENQUIRY");

  const stats = {
    totalLeads: leads.length,
    totalEnquiries: enquiries.length,
    totalTeams: teams.filter((team) => team.active).length,
    unassignedEmails: emails.filter((email) => !email.assigneeId).length,
    valid: emails.filter((email) => email.label === "VALID").length,
    spam: emails.filter((email) => email.label === "SPAM").length,
    openTasks: tasks.filter((task) => task.status !== "DONE").length,
  };

  const now = new Date();
  const perDay: DashboardPoint[] = [];
  for (let index = 13; index >= 0; index -= 1) {
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - index);
    const key = dayKey(date);
    perDay.push({
      date: key,
      leads: leads.filter((email) => dayKey(new Date(email.receivedAt)) === key).length,
      enquiries: enquiries.filter((email) => dayKey(new Date(email.receivedAt)) === key).length,
    });
  }

  const byStatus: DashboardSlice[] = LEAD_STATUSES.map((status) => ({
    key: status,
    label: status.charAt(0) + status.slice(1).toLowerCase(),
    count: emails.filter((email) => email.leadStatus === status).length,
  }));

  const perWebsite: DashboardSlice[] = websites.map((website) => ({
    key: website.id,
    label: website.domain,
    count: emails.filter((email) => email.websiteId === website.id).length,
  }));

  return { stats, perDay, byStatus, perWebsite };
}

export function emailLabelTone(label: EmailLabel): "success" | "danger" | "neutral" {
  if (label === "VALID") return "success";
  if (label === "SPAM") return "danger";
  return "neutral";
}

/** Mirrors the API's check: phone-only manual leads have no reply address. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** Mirrors the API team detail counters: every non-spam email and open task. */
export function teamOpenStats(emails: Email[], tasks: Task[], teamId: string) {
  return {
    openEmails: emails.filter((email) => email.teamId === teamId && email.label !== "SPAM").length,
    openTasks: tasks.filter((task) => task.teamId === teamId && task.status !== "DONE").length,
  };
}
