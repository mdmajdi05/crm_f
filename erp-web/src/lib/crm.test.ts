import { describe, expect, it } from "vitest";
import { toMe } from "@/lib/api-serializers";
import {
  buildDashboard,
  canViewEmail,
  countActiveFilters,
  DEFAULT_PAGE_SIZE,
  emptyFilters,
  filterEmails,
  filtersFromParams,
  filtersToQuery,
  looksLikeEmail,
  paginateEmails,
  scopeEmails,
  scopeTasks,
  teamOpenStats,
} from "@/lib/crm";
import type { Email, Task, Team, Website } from "@/types/api";

const superAdmin = toMe({
  id: "u-super",
  name: "Super Admin",
  email: "admin@example.com",
  isSuperAdmin: true,
  isDeveloper: false,
  memberships: [],
});

const cmsAdmin = toMe({
  id: "u-cms",
  name: "CMS Admin",
  email: "cms@example.com",
  isSuperAdmin: false,
  isDeveloper: false,
  memberships: [{ module: "CMS", role: "ADMIN" }],
});

const crmAdmin = toMe({
  id: "u-crm",
  name: "CRM Admin",
  email: "crm@example.com",
  isSuperAdmin: false,
  isDeveloper: false,
  memberships: [{ module: "CRM", role: "ADMIN" }],
});

const teamLeader = toMe({
  id: "u-leader",
  name: "Team Leader",
  email: "leader@example.com",
  isSuperAdmin: false,
  isDeveloper: false,
  memberships: [{ module: "CRM", role: "TEAM_LEADER" }],
  teamId: "t-1",
});

const member = toMe({
  id: "u-member",
  name: "Member",
  email: "member@example.com",
  isSuperAdmin: false,
  isDeveloper: false,
  memberships: [{ module: "CRM", role: "MEMBER" }],
  teamId: "t-1",
});

function makeEmail(overrides: Partial<Email> & Pick<Email, "id" | "receivedAt">): Email {
  return {
    subject: `Subject ${overrides.id}`,
    fromName: "Sender",
    fromEmail: "sender@example.com",
    toEmail: "sales@example.com",
    websiteId: "w-1",
    websiteDomain: "one.example.com",
    category: "LEAD",
    department: "SALES",
    label: "UNREVIEWED",
    preview: "Preview text",
    bodyHtml: "<p>Preview text</p>",
    attachments: [],
    replies: [],
    assignmentHistory: [],
    leadStatus: "NEW",
    ...overrides,
  };
}

function makeTeam(overrides: Partial<Team> & Pick<Team, "id">): Team {
  return {
    name: `Team ${overrides.id}`,
    type: "SALES",
    leaderId: "u-leader",
    adminId: "u-crm",
    memberIds: [],
    active: true,
    createdAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> & Pick<Task, "id">): Task {
  return {
    title: `Task ${overrides.id}`,
    description: "",
    status: "TODO",
    priority: "MEDIUM",
    dueDate: "2026-12-20T00:00:00.000Z",
    assigneeId: "u-member",
    createdById: "u-leader",
    teamId: "t-1",
    ...overrides,
  };
}

function makeWebsite(id: string, domain: string): Website {
  return {
    id,
    domain,
    title: domain,
    metaDescription: "",
    status: "LIVE",
    createdAt: "2026-12-01T00:00:00.000Z",
    socialLinks: [],
    emails: [],
    phones: [],
    addresses: [],
    mailboxes: [],
    productCount: 0,
    blogCount: 0,
  };
}

const EMAILS: Email[] = [
  makeEmail({
    id: "e-1",
    receivedAt: "2026-12-16T10:00:00.000Z",
    subject: "Request for seal kit",
    fromName: "Alice Buyer",
    preview: "Please quote the seal kit",
    label: "VALID",
    teamId: "t-1",
    assigneeId: "u-member",
  }),
  makeEmail({
    id: "e-2",
    receivedAt: "2026-12-15T09:00:00.000Z",
    label: "UNREVIEWED",
    teamId: "t-1",
    leadStatus: "CONTACTED",
  }),
  makeEmail({
    id: "e-3",
    receivedAt: "2026-12-14T08:00:00.000Z",
    websiteId: "w-2",
    websiteDomain: "two.example.com",
    category: "ENQUIRY",
    department: "PURCHASE",
    label: "SPAM",
    teamId: "t-2",
    assigneeId: "u-other",
  }),
  makeEmail({
    id: "e-4",
    receivedAt: "2026-12-13T08:00:00.000Z",
    websiteId: "w-2",
    websiteDomain: "two.example.com",
    category: "ENQUIRY",
    department: "PURCHASE",
    label: "VALID",
    teamId: "t-2",
    assigneeId: "u-other",
  }),
];

const TEAMS: Team[] = [
  makeTeam({ id: "t-1", memberIds: ["u-member"] }),
  makeTeam({
    id: "t-2",
    name: "Purchase team",
    type: "PURCHASE",
    leaderId: "u-leader-purchase",
    memberIds: ["u-other"],
  }),
  makeTeam({ id: "t-3", name: "Archived team", active: false }),
];

const TASKS: Task[] = [
  makeTask({ id: "tk-1" }),
  makeTask({ id: "tk-2", teamId: "t-2", assigneeId: "u-other", status: "DONE" }),
  makeTask({ id: "tk-3", teamId: "t-1", assigneeId: "u-other" }),
];

const WEBSITES: Website[] = [
  makeWebsite("w-1", "one.example.com"),
  makeWebsite("w-2", "two.example.com"),
];

describe("scopeEmails", () => {
  it("shows everything to the super-admin", () => {
    expect(scopeEmails(EMAILS, superAdmin)).toHaveLength(EMAILS.length);
  });

  it("shows nothing to a CMS-only admin", () => {
    expect(scopeEmails(EMAILS, cmsAdmin)).toHaveLength(0);
  });

  it("shows every CRM email to a CRM admin", () => {
    expect(scopeEmails(EMAILS, crmAdmin)).toHaveLength(EMAILS.length);
  });

  it("limits a team leader to their own team", () => {
    const scoped = scopeEmails(EMAILS, teamLeader);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((email) => email.teamId === teamLeader.teamId)).toBe(true);
  });

  it("limits a member to their own assignments", () => {
    const scoped = scopeEmails(EMAILS, member);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((email) => email.assigneeId === member.id)).toBe(true);
  });
});

describe("scopeTasks", () => {
  it("keeps members on their own tasks", () => {
    const scoped = scopeTasks(TASKS, member);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((task) => task.assigneeId === member.id)).toBe(true);
  });

  it("keeps team leaders inside their team", () => {
    const scoped = scopeTasks(TASKS, teamLeader);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((task) => task.teamId === teamLeader.teamId)).toBe(true);
  });
});

describe("canViewEmail", () => {
  it("lets a member open their own email and blocks another member's", () => {
    const mine = EMAILS.find((email) => email.assigneeId === member.id);
    const other = EMAILS.find((email) => email.assigneeId && email.assigneeId !== member.id);
    expect(mine).toBeDefined();
    expect(other).toBeDefined();
    if (!mine || !other) return;
    expect(canViewEmail(member, mine)).toBe(true);
    expect(canViewEmail(member, other)).toBe(false);
  });

  it("blocks CMS admins entirely", () => {
    expect(canViewEmail(cmsAdmin, EMAILS[0])).toBe(false);
  });
});

describe("filterEmails", () => {
  it("filters by label", () => {
    const valid = filterEmails(EMAILS, { label: "VALID" });
    expect(valid.length).toBeGreaterThan(0);
    expect(valid.every((email) => email.label === "VALID")).toBe(true);
  });

  it("filters by website and department together", () => {
    const filtered = filterEmails(EMAILS, {
      websiteId: "w-1",
      department: "SALES",
    });
    expect(
      filtered.every((email) => email.websiteId === "w-1" && email.department === "SALES"),
    ).toBe(true);
  });

  it("searches subject, sender and preview", () => {
    const filtered = filterEmails(EMAILS, { q: "seal" });
    expect(filtered.map((email) => email.id)).toEqual(["e-1"]);
  });

  it("filters by an inclusive date range", () => {
    const filtered = filterEmails(EMAILS, { from: "2026-12-16", to: "2026-12-16" });
    expect(filtered.map((email) => email.id)).toEqual(["e-1"]);
  });

  it("returns nothing when the range excludes the data", () => {
    expect(filterEmails(EMAILS, { from: "2030-01-01", to: "2030-01-02" })).toHaveLength(0);
  });
});

describe("paginateEmails", () => {
  it("sorts newest first and respects the page size", () => {
    const paged = paginateEmails(EMAILS, { page: 1, pageSize: 2 });
    expect(paged.items.map((email) => email.id)).toEqual(["e-1", "e-2"]);
    expect(paged.meta.total).toBe(EMAILS.length);
    const times = paged.items.map((email) => new Date(email.receivedAt).getTime());
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it("clamps out-of-range pages", () => {
    const paged = paginateEmails(EMAILS, { page: 9999 });
    expect(paged.meta.page).toBe(paged.meta.totalPages);
    expect(paged.meta.pageSize).toBe(DEFAULT_PAGE_SIZE);
  });

  it("still returns a page for an empty result", () => {
    const paged = paginateEmails([], { page: 3 });
    expect(paged.items).toEqual([]);
    expect(paged.meta.totalPages).toBe(1);
    expect(paged.meta.page).toBe(1);
  });
});

describe("URL filters", () => {
  it("round-trips through the query string", () => {
    const params = new URLSearchParams(
      "websiteId=w-2&category=LEAD&department=SALES&label=SPAM&teamId=t-1&assigneeId=u-5&q=seal&from=2026-12-01&to=2026-12-16&page=2&pageSize=10",
    );
    const filters = filtersFromParams(params);
    expect(filters).toMatchObject({
      websiteId: "w-2",
      category: "LEAD",
      department: "SALES",
      label: "SPAM",
      teamId: "t-1",
      assigneeId: "u-5",
      q: "seal",
      from: "2026-12-01",
      to: "2026-12-16",
      page: 2,
      pageSize: 10,
    });

    const roundTrip = filtersFromParams(new URLSearchParams(filtersToQuery(filters)));
    expect(roundTrip).toEqual(filters);
  });

  it("ignores invalid enum values and clamps page sizes", () => {
    const filters = filtersFromParams(
      new URLSearchParams("category=BOGUS&label=NOPE&page=-2&pageSize=999"),
    );
    expect(filters.category).toBeUndefined();
    expect(filters.label).toBeUndefined();
    expect(filters.page).toBe(1);
    expect(filters.pageSize).toBe(DEFAULT_PAGE_SIZE);
  });

  it("omits defaults from the query string", () => {
    expect(filtersToQuery(emptyFilters())).toBe("");
    expect(filtersToQuery({ page: 1, pageSize: DEFAULT_PAGE_SIZE, label: "VALID" })).toBe(
      "label=VALID",
    );
  });

  it("counts only the active filters", () => {
    expect(countActiveFilters(emptyFilters())).toBe(0);
    expect(countActiveFilters({ label: "VALID", q: "seal" })).toBe(2);
  });
});

describe("buildDashboard", () => {
  const dashboard = buildDashboard(EMAILS, TEAMS, TASKS, WEBSITES);

  it("derives counts from the emails, teams and tasks", () => {
    expect(dashboard.stats.totalLeads).toBe(
      EMAILS.filter((email) => email.category === "LEAD").length,
    );
    expect(dashboard.stats.totalEnquiries).toBe(
      EMAILS.filter((email) => email.category === "ENQUIRY").length,
    );
    expect(dashboard.stats.totalTeams).toBe(TEAMS.filter((team) => team.active).length);
    expect(dashboard.stats.unassignedEmails).toBe(
      EMAILS.filter((email) => !email.assigneeId).length,
    );
    expect(dashboard.stats.openTasks).toBe(TASKS.filter((task) => task.status !== "DONE").length);
  });

  it("produces a 14-day trend and one slice per lead status", () => {
    expect(dashboard.perDay).toHaveLength(14);
    expect(dashboard.byStatus).toHaveLength(5);
    expect(dashboard.byStatus.reduce((sum, slice) => sum + slice.count, 0)).toBe(EMAILS.length);
  });

  it("lists every website", () => {
    expect(dashboard.perWebsite.map((slice) => slice.key)).toEqual(
      WEBSITES.map((website) => website.id),
    );
    expect(dashboard.perWebsite.reduce((sum, slice) => sum + slice.count, 0)).toBe(EMAILS.length);
  });
});

describe("looksLikeEmail", () => {
  it("detects phone-only manual leads so the reply UI can hide the composer", () => {
    expect(looksLikeEmail("lead@example.com")).toBe(true);
    expect(looksLikeEmail("+1 (555) 010-2000")).toBe(false);
    expect(looksLikeEmail("")).toBe(false);
  });
});

describe("teamOpenStats", () => {
  it("counts non-spam emails and open tasks in a team", () => {
    const stats = teamOpenStats(EMAILS, TASKS, "t-1");
    expect(stats.openEmails).toBe(
      EMAILS.filter((email) => email.teamId === "t-1" && email.label !== "SPAM").length,
    );
    expect(stats.openTasks).toBe(
      TASKS.filter((task) => task.teamId === "t-1" && task.status !== "DONE").length,
    );
  });
});
