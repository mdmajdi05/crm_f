import { describe, expect, it } from "vitest";
import { toMe } from "@/lib/api-serializers";
import {
  can,
  canAny,
  canManageUsers,
  isCmsAdmin,
  isCrmAdmin,
  isHrmsAdmin,
  isHrmsApprover,
  isMember,
  isSuperAdmin,
  isTeamLeader,
} from "@/lib/permissions";
import { PERMISSIONS } from "@/types/api";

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

const hrmsAdmin = toMe({
  id: "u-hrms-admin",
  name: "HRMS Admin",
  email: "hrms.admin@example.com",
  isSuperAdmin: false,
  isDeveloper: false,
  memberships: [{ module: "HRMS", role: "ADMIN" }],
});

const hrmsLeader = toMe({
  id: "u-hrms-leader",
  name: "HRMS Leader",
  email: "hrms.leader@example.com",
  isSuperAdmin: false,
  isDeveloper: false,
  memberships: [{ module: "HRMS", role: "TEAM_LEADER" }],
});

const hrmsMember = toMe({
  id: "u-hrms-member",
  name: "HRMS Member",
  email: "hrms.member@example.com",
  isSuperAdmin: false,
  isDeveloper: false,
  memberships: [{ module: "HRMS", role: "MEMBER" }],
});

describe("can", () => {
  it("grants every permission to the super-admin", () => {
    for (const permission of PERMISSIONS) {
      expect(can(superAdmin, permission)).toBe(true);
    }
  });

  it("keeps a member inside the CRM screens", () => {
    expect(can(member, "crm.emails.view")).toBe(true);
    expect(can(member, "crm.tasks.view")).toBe(true);
    expect(can(member, "crm.dashboard.view")).toBe(false);
    expect(can(member, "crm.teams.view")).toBe(false);
    expect(can(member, "crm.emails.label")).toBe(false);
    expect(can(member, "cms.access")).toBe(false);
  });

  it("lets a team leader assign and label within CRM", () => {
    expect(can(teamLeader, "crm.emails.label")).toBe(true);
    expect(can(teamLeader, "crm.emails.assign")).toBe(true);
    expect(can(teamLeader, "crm.teams.manage")).toBe(false);
    expect(can(teamLeader, "crm.users.manage")).toBe(false);
  });

  it("gives the CMS admin only CMS permissions", () => {
    expect(can(cmsAdmin, "cms.access")).toBe(true);
    expect(can(cmsAdmin, "cms.mailboxes")).toBe(true);
    expect(can(cmsAdmin, "crm.emails.view")).toBe(false);
    expect(can(cmsAdmin, "users.manage")).toBe(false);
  });

  it("lets a CRM admin manage CRM but not CMS", () => {
    expect(can(crmAdmin, "crm.teams.manage")).toBe(true);
    expect(can(crmAdmin, "crm.users.manage")).toBe(true);
    expect(can(crmAdmin, "cms.access")).toBe(false);
  });
});

describe("canAny", () => {
  it("is true when at least one permission is granted", () => {
    expect(canAny(member, ["crm.dashboard.view", "crm.emails.view"])).toBe(true);
    expect(canAny(member, ["crm.dashboard.view", "users.manage"])).toBe(false);
  });
});

describe("role helpers", () => {
  it("identifies roles", () => {
    expect(isSuperAdmin(superAdmin)).toBe(true);
    expect(isCmsAdmin(cmsAdmin)).toBe(true);
    expect(isCrmAdmin(crmAdmin)).toBe(true);
    expect(isTeamLeader(teamLeader)).toBe(true);
    expect(isMember(member)).toBe(true);
    expect(isCrmAdmin(cmsAdmin)).toBe(false);
  });
});

describe("canManageUsers", () => {
  it("is limited to super-admins and CRM admins", () => {
    expect(canManageUsers(superAdmin)).toBe(true);
    expect(canManageUsers(crmAdmin)).toBe(true);
    expect(canManageUsers(cmsAdmin)).toBe(false);
    expect(canManageUsers(teamLeader)).toBe(false);
    expect(canManageUsers(member)).toBe(false);
  });
});

describe("HRMS permissions", () => {
  it("gives an HRMS admin payroll and management rights", () => {
    expect(can(hrmsAdmin, "hrms.access")).toBe(true);
    expect(can(hrmsAdmin, "hrms.payroll.manage")).toBe(true);
    expect(can(hrmsAdmin, "hrms.employees.manage")).toBe(true);
    expect(isHrmsAdmin(hrmsAdmin)).toBe(true);
    expect(isHrmsApprover(hrmsAdmin)).toBe(true);
    expect(can(hrmsAdmin, "crm.emails.view")).toBe(false);
  });

  it("gives an HRMS leader approval rights but not payroll", () => {
    expect(can(hrmsLeader, "hrms.leave.approve")).toBe(true);
    expect(can(hrmsLeader, "hrms.timesheets.approve")).toBe(true);
    expect(can(hrmsLeader, "hrms.reports.view")).toBe(true);
    expect(can(hrmsLeader, "hrms.payroll.view")).toBe(false);
    expect(isHrmsAdmin(hrmsLeader)).toBe(false);
    expect(isHrmsApprover(hrmsLeader)).toBe(true);
    expect(hrmsLeader.role).toBe("TEAM_LEADER");
  });

  it("keeps an HRMS member to self-service permissions", () => {
    expect(can(hrmsMember, "hrms.access")).toBe(true);
    expect(can(hrmsMember, "hrms.leave.request")).toBe(true);
    expect(can(hrmsMember, "hrms.timesheets.manage")).toBe(true);
    expect(can(hrmsMember, "hrms.leave.approve")).toBe(false);
    expect(can(hrmsMember, "hrms.payroll.view")).toBe(false);
    expect(can(hrmsMember, "hrms.reports.view")).toBe(false);
    expect(isHrmsAdmin(hrmsMember)).toBe(false);
    expect(isHrmsApprover(hrmsMember)).toBe(false);
  });

  it("does not grant HRMS permissions to CRM or CMS users", () => {
    expect(can(crmAdmin, "hrms.access")).toBe(false);
    expect(can(cmsAdmin, "hrms.access")).toBe(false);
  });
});
