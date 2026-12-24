import type { Prisma } from "@/generated/prisma/client";
import type { ModuleName, Role } from "@/generated/prisma/enums";
import type { SessionUser } from "./auth";
import { ApiError } from "./handler";

export const PERMISSIONS = [
  "crm.dashboard.view",
  "crm.teams.view",
  "crm.teams.manage",
  "crm.emails.view",
  "crm.emails.label",
  "crm.emails.assign",
  "crm.templates.view",
  "crm.templates.manage",
  "crm.tasks.view",
  "crm.tasks.manage",
  "crm.users.manage",
  "cms.access",
  "cms.manage",
  "cms.mailboxes",
  "users.manage",
  "profile.view",
  "hrms.access",
  "hrms.dashboard.view",
  "hrms.employees.view",
  "hrms.employees.manage",
  "hrms.org.manage",
  "hrms.leave.view",
  "hrms.leave.request",
  "hrms.leave.approve",
  "hrms.leave.manage",
  "hrms.attendance.view",
  "hrms.attendance.manage",
  "hrms.attendance.approve",
  "hrms.timesheets.view",
  "hrms.timesheets.manage",
  "hrms.timesheets.approve",
  "hrms.payroll.view",
  "hrms.payroll.manage",
  "hrms.reports.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function hasRole(user: SessionUser, module: ModuleName, role: Role): boolean {
  if (user.isSuperAdmin) return true;
  return user.memberships.some((item) => item.module === module && item.role === role);
}

export function roleIn(user: SessionUser, module: ModuleName): Role | undefined {
  if (user.isSuperAdmin) return "ADMIN";
  return user.memberships.find((item) => item.module === module)?.role;
}

export function hasModule(user: SessionUser, module: ModuleName): boolean {
  return user.isSuperAdmin || user.memberships.some((item) => item.module === module);
}

export function requireModule(user: SessionUser, module: ModuleName): void {
  if (!hasModule(user, module)) throw new ApiError(403, "FORBIDDEN");
}

export function requireSuperAdmin(user: SessionUser): void {
  if (!user.isSuperAdmin) throw new ApiError(403, "FORBIDDEN");
}

export function isCrmAdmin(user: SessionUser): boolean {
  return hasRole(user, "CRM", "ADMIN");
}

export function isCmsAdmin(user: SessionUser): boolean {
  return hasRole(user, "CMS", "ADMIN");
}

export function isCrmTeamLeader(user: SessionUser): boolean {
  return hasRole(user, "CRM", "TEAM_LEADER");
}

export function isCrmMember(user: SessionUser): boolean {
  return hasRole(user, "CRM", "MEMBER");
}

export function canManageCrmUsers(user: SessionUser): boolean {
  return user.isSuperAdmin || isCrmAdmin(user);
}

export function canManageUsers(user: SessionUser): boolean {
  return user.isSuperAdmin || isCrmAdmin(user);
}

export function permissionsFor(user: SessionUser): Permission[] {
  const permissions = new Set<Permission>(["profile.view"]);
  const crmRole = roleIn(user, "CRM");
  const cmsRole = roleIn(user, "CMS");

  if (user.isSuperAdmin || canManageUsers(user)) permissions.add("users.manage");
  if (user.isSuperAdmin || isCrmAdmin(user)) permissions.add("crm.users.manage");

  if (crmRole) {
    permissions.add("crm.emails.view");
    permissions.add("crm.templates.view");
    permissions.add("crm.tasks.view");
    if (crmRole === "ADMIN" || crmRole === "TEAM_LEADER") {
      permissions.add("crm.dashboard.view");
      permissions.add("crm.teams.view");
    }
    if (crmRole === "ADMIN") {
      permissions.add("crm.teams.manage");
      permissions.add("crm.templates.manage");
      permissions.add("crm.users.manage");
    }
    if (crmRole === "ADMIN" || crmRole === "TEAM_LEADER") {
      // Team leaders create, reassign and delete tasks within their scope, so
      // their permission list must include tasks.manage to match the API.
      permissions.add("crm.tasks.manage");
      permissions.add("crm.emails.label");
      permissions.add("crm.emails.assign");
    }
  }

  if (cmsRole === "ADMIN") {
    permissions.add("cms.access");
    permissions.add("cms.manage");
    permissions.add("cms.mailboxes");
  }

  const hrmsRole = roleIn(user, "HRMS");
  if (hrmsRole) {
    permissions.add("hrms.access");
    permissions.add("hrms.dashboard.view");
    permissions.add("hrms.employees.view");
    permissions.add("hrms.leave.view");
    permissions.add("hrms.leave.request");
    permissions.add("hrms.attendance.view");
    permissions.add("hrms.timesheets.view");
    permissions.add("hrms.timesheets.manage");
    if (hrmsRole === "ADMIN" || hrmsRole === "TEAM_LEADER") {
      permissions.add("hrms.leave.approve");
      permissions.add("hrms.attendance.manage");
      permissions.add("hrms.attendance.approve");
      permissions.add("hrms.timesheets.approve");
      permissions.add("hrms.reports.view");
    }
    if (hrmsRole === "ADMIN") {
      permissions.add("hrms.employees.manage");
      permissions.add("hrms.org.manage");
      permissions.add("hrms.leave.manage");
      permissions.add("hrms.attendance.manage");
      permissions.add("hrms.payroll.view");
      permissions.add("hrms.payroll.manage");
    }
  }

  return [...permissions];
}

export function isHrmsAdmin(user: SessionUser): boolean {
  return user.isSuperAdmin || hasRole(user, "HRMS", "ADMIN");
}

export function isHrmsLeader(user: SessionUser): boolean {
  return user.isSuperAdmin || hasRole(user, "HRMS", "TEAM_LEADER");
}

/**
 * Every CRM query must include this scope in the service layer, not only in the
 * route. A record outside the scope is reported as 404, never 403.
 */
export function emailScope(user: SessionUser): Prisma.EmailWhereInput {
  if (user.isSuperAdmin || hasRole(user, "CRM", "ADMIN")) return {};
  if (hasRole(user, "CRM", "TEAM_LEADER")) return { team: { leaderId: user.id } };
  if (hasRole(user, "CRM", "MEMBER")) return { assigneeId: user.id };
  throw new ApiError(403, "FORBIDDEN");
}

export function teamScope(user: SessionUser): Prisma.TeamWhereInput {
  if (user.isSuperAdmin || hasRole(user, "CRM", "ADMIN")) return {};
  if (hasRole(user, "CRM", "TEAM_LEADER")) return { leaderId: user.id };
  throw new ApiError(403, "FORBIDDEN");
}

export function taskScope(user: SessionUser): Prisma.TaskWhereInput {
  if (user.isSuperAdmin || hasRole(user, "CRM", "ADMIN")) return {};
  if (hasRole(user, "CRM", "TEAM_LEADER")) {
    return { OR: [{ team: { leaderId: user.id } }, { assigneeId: user.id }] };
  }
  if (hasRole(user, "CRM", "MEMBER")) return { assigneeId: user.id };
  throw new ApiError(403, "FORBIDDEN");
}

export interface EmailAccessShape {
  teamId: string | null;
  assigneeId: string | null;
  team: { leaderId: string } | null;
}

export function canViewEmail(user: SessionUser, email: EmailAccessShape): boolean {
  if (user.isSuperAdmin || hasRole(user, "CRM", "ADMIN")) return true;
  if (hasRole(user, "CRM", "TEAM_LEADER")) return email.team?.leaderId === user.id;
  if (hasRole(user, "CRM", "MEMBER")) return email.assigneeId === user.id;
  return false;
}

export function canLabelEmail(user: SessionUser, email: EmailAccessShape): boolean {
  if (user.isSuperAdmin || hasRole(user, "CRM", "ADMIN")) return true;
  if (hasRole(user, "CRM", "TEAM_LEADER")) return email.team?.leaderId === user.id;
  return false;
}

export function canAssignEmail(user: SessionUser, email: EmailAccessShape): boolean {
  return canLabelEmail(user, email);
}
