import type { Prisma } from "@/generated/prisma/client";
import type { Department, LeadStatus } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth";
import { lastUtcDays, parseDateOnly, toDateOnly } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { emailScope, isCrmAdmin, isCrmTeamLeader, taskScope } from "@/lib/rbac";
import { requireCrmDashboard } from "./policy";

export interface DashboardFilters {
  websiteId?: string;
  department?: Department;
  from?: string;
  to?: string;
}

const LEAD_STATUSES: LeadStatus[] = ["NEW", "CONTACTED", "QUOTED", "WON", "LOST"];
const TREND_DAYS = 14;

export async function getDashboard(actor: SessionUser, filters: DashboardFilters) {
  requireCrmDashboard(actor);

  const conditions: Prisma.EmailWhereInput[] = [emailScope(actor)];
  if (filters.websiteId) conditions.push({ websiteId: filters.websiteId });
  if (filters.department) conditions.push({ department: filters.department });

  const from = parseDateOnly(filters.from);
  const to = parseDateOnly(filters.to, true);
  if (from || to) {
    conditions.push({
      receivedAt: {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      },
    });
  }

  const taskFilters: Prisma.TaskWhereInput[] = [taskScope(actor), { status: { not: "DONE" } }];
  if (filters.websiteId) taskFilters.push({ email: { websiteId: filters.websiteId } });
  if (filters.department) {
    taskFilters.push({
      OR: [
        { team: { department: filters.department } },
        { email: { department: filters.department } },
      ],
    });
  }
  if (from || to) {
    taskFilters.push({
      createdAt: {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      },
    });
  }

  const [emails, openTasks, websites, teamCounts] = await Promise.all([
    prisma.email.findMany({
      where: { AND: conditions },
      select: {
        category: true,
        label: true,
        leadStatus: true,
        assigneeId: true,
        websiteId: true,
        receivedAt: true,
      },
    }),
    prisma.task.count({ where: { AND: taskFilters } }),
    prisma.website.findMany({ select: { id: true, domain: true }, orderBy: { domain: "asc" } }),
    countTeams(actor),
  ]);

  const leadsByStatus = Object.fromEntries(LEAD_STATUSES.map((status) => [status, 0])) as Record<
    LeadStatus,
    number
  >;
  const perWebsite = new Map<string, { leads: number; enquiries: number }>();
  const perDay = new Map<string, { leads: number; enquiries: number }>();

  let totalLeads = 0;
  let totalEnquiries = 0;
  let unassigned = 0;
  let valid = 0;
  let spam = 0;

  for (const email of emails) {
    // Spam is not work: it never needs an owner or a place in the pipeline.
    if (email.label === "VALID") valid += 1;
    if (email.label === "SPAM") {
      spam += 1;
      continue;
    }
    if (!email.assigneeId) unassigned += 1;

    if (email.category === "LEAD") {
      totalLeads += 1;
      if (email.leadStatus) {
        leadsByStatus[email.leadStatus] = (leadsByStatus[email.leadStatus] ?? 0) + 1;
      }
      const site = perWebsite.get(email.websiteId) ?? { leads: 0, enquiries: 0 };
      site.leads += 1;
      perWebsite.set(email.websiteId, site);

      const day = toDateOnly(email.receivedAt);
      const bucket = perDay.get(day) ?? { leads: 0, enquiries: 0 };
      bucket.leads += 1;
      perDay.set(day, bucket);
    } else if (email.category === "ENQUIRY") {
      totalEnquiries += 1;
      const site = perWebsite.get(email.websiteId) ?? { leads: 0, enquiries: 0 };
      site.enquiries += 1;
      perWebsite.set(email.websiteId, site);

      const day = toDateOnly(email.receivedAt);
      const bucket = perDay.get(day) ?? { leads: 0, enquiries: 0 };
      bucket.enquiries += 1;
      perDay.set(day, bucket);
    }
  }

  const trendEnd = to ?? new Date();
  const fromDay = from ? toDateOnly(from) : undefined;

  return {
    totalLeads,
    totalEnquiries,
    unassigned,
    valid,
    spam,
    openTasks,
    teams: teamCounts,
    leadsByStatus,
    byWebsite: websites.map((website) => ({
      websiteId: website.id,
      domain: website.domain,
      leads: perWebsite.get(website.id)?.leads ?? 0,
      enquiries: perWebsite.get(website.id)?.enquiries ?? 0,
    })),
    daily: lastUtcDays(TREND_DAYS, trendEnd)
      .filter((date) => !fromDay || date >= fromDay)
      .map((date) => ({
        date,
        leads: perDay.get(date)?.leads ?? 0,
        enquiries: perDay.get(date)?.enquiries ?? 0,
      })),
  };
}

async function countTeams(actor: SessionUser) {
  const base: Prisma.TeamWhereInput = { isActive: true };
  let scope: Prisma.TeamWhereInput = {};
  if (!actor.isSuperAdmin) {
    if (isCrmAdmin(actor)) scope = {};
    else if (isCrmTeamLeader(actor)) scope = { leaderId: actor.id };
    else return { total: 0, sales: 0, purchase: 0 };
  }

  const [total, sales, purchase] = await Promise.all([
    prisma.team.count({ where: { ...base, ...scope } }),
    prisma.team.count({ where: { ...base, ...scope, department: "SALES" } }),
    prisma.team.count({ where: { ...base, ...scope, department: "PURCHASE" } }),
  ]);

  return { total, sales, purchase };
}
