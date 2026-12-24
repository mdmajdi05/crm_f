import type { Me, Permission } from "@/types/api";

export const can = (me: Me, permission: Permission) => me.permissions.includes(permission);

export const canAny = (me: Me, permissions: Permission[]) =>
  permissions.some((permission) => me.permissions.includes(permission));

export const isSuperAdmin = (me: Me) => me.role === "SUPER_ADMIN";

/** CRM management rights come from the server-computed permission list. */
export const isCrmAdmin = (me: Me) => can(me, "crm.users.manage");

/** CMS management rights come from the server-computed permission list. */
export const isCmsAdmin = (me: Me) => can(me, "cms.manage");

export const isTeamLeader = (me: Me) =>
  can(me, "crm.emails.assign") && !can(me, "crm.teams.manage") && !can(me, "crm.users.manage");

export const isMember = (me: Me) =>
  can(me, "crm.emails.view") && !can(me, "crm.emails.assign") && !can(me, "crm.tasks.manage");

export const canManageUsers = (me: Me) => can(me, "users.manage") || can(me, "crm.users.manage");

/** HRMS management rights come from the server-computed permission list. */
export const isHrmsAdmin = (me: Me) => can(me, "hrms.employees.manage");

export const isHrmsApprover = (me: Me) =>
  can(me, "hrms.leave.approve") ||
  can(me, "hrms.attendance.approve") ||
  can(me, "hrms.timesheets.approve");
