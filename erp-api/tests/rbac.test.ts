import { describe, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth";
import {
  canAssignEmail,
  canLabelEmail,
  canViewEmail,
  emailScope,
  hasModule,
  hasRole,
  isCmsAdmin,
  isCrmAdmin,
  isHrmsAdmin,
  isHrmsLeader,
  permissionsFor,
  roleIn,
  taskScope,
  teamScope,
} from "@/lib/rbac";
import {
  canViewEmployeeSensitive,
  maskSensitive,
  serializeEmployee,
} from "@/modules/hrms/serializer";

function user(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "u1",
    name: "Test User",
    email: "test@example.com",
    phone: null,
    avatarUrl: null,
    isSuperAdmin: false,
    isDeveloper: false,
    status: "ACTIVE",
    memberships: [],
    ...overrides,
  };
}

describe("role matrix", () => {
  it("grants the super-admin every permission and an unscoped email query", () => {
    const superAdmin = user({ isSuperAdmin: true });
    const permissions = permissionsFor(superAdmin);

    expect(permissions).toContain("crm.dashboard.view");
    expect(permissions).toContain("crm.users.manage");
    expect(permissions).toContain("cms.mailboxes");
    expect(permissions).toContain("users.manage");
    expect(emailScope(superAdmin)).toEqual({});
    expect(roleIn(superAdmin, "CRM")).toBe("ADMIN");
    expect(hasRole(superAdmin, "CMS", "ADMIN")).toBe(true);
  });

  it("gives a CRM admin management rights and an unscoped email query", () => {
    const admin = user({ memberships: [{ module: "CRM", role: "ADMIN" }] });
    const permissions = permissionsFor(admin);

    expect(isCrmAdmin(admin)).toBe(true);
    expect(permissions).toEqual(
      expect.arrayContaining([
        "crm.dashboard.view",
        "crm.teams.manage",
        "crm.emails.label",
        "crm.emails.assign",
        "crm.tasks.manage",
        "crm.users.manage",
        "users.manage",
      ]),
    );
    expect(emailScope(admin)).toEqual({});
    expect(teamScope(admin)).toEqual({});
  });

  it("scopes a team leader to the teams they lead", () => {
    const leader = user({ memberships: [{ module: "CRM", role: "TEAM_LEADER" }] });
    const permissions = permissionsFor(leader);

    expect(permissions).toContain("crm.teams.view");
    expect(permissions).toContain("crm.tasks.manage");
    expect(permissions).toContain("crm.emails.label");
    expect(permissions).not.toContain("crm.teams.manage");
    expect(permissions).not.toContain("crm.users.manage");
    expect(emailScope(leader)).toEqual({ team: { leaderId: "u1" } });
    expect(teamScope(leader)).toEqual({ leaderId: "u1" });
    expect(taskScope(leader)).toEqual({
      OR: [{ team: { leaderId: "u1" } }, { assigneeId: "u1" }],
    });
  });

  it("scopes a member to their assigned emails and tasks", () => {
    const member = user({ memberships: [{ module: "CRM", role: "MEMBER" }] });
    const permissions = permissionsFor(member);

    expect(permissions).toContain("crm.emails.view");
    expect(permissions).toContain("crm.tasks.view");
    expect(permissions).not.toContain("crm.emails.label");
    expect(permissions).not.toContain("crm.dashboard.view");
    expect(emailScope(member)).toEqual({ assigneeId: "u1" });
    expect(taskScope(member)).toEqual({ assigneeId: "u1" });
  });

  it("keeps modules separate: a CMS admin gets no CRM permission", () => {
    const cmsAdmin = user({ memberships: [{ module: "CMS", role: "ADMIN" }] });
    const permissions = permissionsFor(cmsAdmin);

    expect(isCmsAdmin(cmsAdmin)).toBe(true);
    expect(hasModule(cmsAdmin, "HRMS")).toBe(false);
    expect(permissions).toContain("cms.access");
    expect(permissions).toContain("cms.manage");
    expect(permissions).not.toContain("crm.emails.view");
  });

  it("refuses scoped queries for a user with no CRM membership", () => {
    const outsider = user();
    expect(() => emailScope(outsider)).toThrowError(/FORBIDDEN/);
    expect(() => taskScope(outsider)).toThrowError(/FORBIDDEN/);
    expect(() => teamScope(outsider)).toThrowError(/FORBIDDEN/);
  });
});

describe("HRMS role matrix", () => {
  it("gives a member the self-service HRMS permissions only", () => {
    const member = user({ memberships: [{ module: "HRMS", role: "MEMBER" }] });
    const permissions = permissionsFor(member);

    expect(isHrmsAdmin(member)).toBe(false);
    expect(isHrmsLeader(member)).toBe(false);
    expect(permissions).toEqual(
      expect.arrayContaining([
        "hrms.access",
        "hrms.dashboard.view",
        "hrms.employees.view",
        "hrms.leave.view",
        "hrms.leave.request",
        "hrms.attendance.view",
        "hrms.timesheets.view",
        "hrms.timesheets.manage",
      ]),
    );
    expect(permissions).not.toContain("hrms.leave.approve");
    expect(permissions).not.toContain("hrms.attendance.manage");
    expect(permissions).not.toContain("hrms.payroll.view");
    expect(permissions).not.toContain("hrms.reports.view");
  });

  it("gives an HRMS team leader approval and reporting rights", () => {
    const leader = user({ memberships: [{ module: "HRMS", role: "TEAM_LEADER" }] });
    const permissions = permissionsFor(leader);

    expect(isHrmsLeader(leader)).toBe(true);
    expect(isHrmsAdmin(leader)).toBe(false);
    expect(permissions).toEqual(
      expect.arrayContaining([
        "hrms.leave.approve",
        "hrms.attendance.manage",
        "hrms.attendance.approve",
        "hrms.timesheets.approve",
        "hrms.reports.view",
      ]),
    );
    expect(permissions).not.toContain("hrms.employees.manage");
    expect(permissions).not.toContain("hrms.payroll.view");
  });

  it("gives an HRMS admin payroll and configuration rights", () => {
    const admin = user({ memberships: [{ module: "HRMS", role: "ADMIN" }] });
    const permissions = permissionsFor(admin);

    expect(isHrmsAdmin(admin)).toBe(true);
    expect(permissions).toEqual(
      expect.arrayContaining([
        "hrms.employees.manage",
        "hrms.org.manage",
        "hrms.leave.manage",
        "hrms.payroll.view",
        "hrms.payroll.manage",
        "hrms.reports.view",
      ]),
    );
  });

  it("keeps HRMS permissions away from users without an HRMS membership", () => {
    const outsourced = user({ memberships: [{ module: "CRM", role: "ADMIN" }] });
    const permissions = permissionsFor(outsourced);

    expect(hasModule(outsourced, "HRMS")).toBe(false);
    expect(permissions.some((permission) => permission.startsWith("hrms."))).toBe(false);
  });

  it("grants the super-admin every HRMS permission", () => {
    const superAdmin = user({ isSuperAdmin: true });
    const permissions = permissionsFor(superAdmin);

    expect(permissions).toContain("hrms.payroll.manage");
    expect(permissions).toContain("hrms.leave.approve");
    expect(isHrmsAdmin(superAdmin)).toBe(true);
  });
});

describe("HRMS sensitive data masking", () => {
  const employee = {
    userId: "self-user",
    bankName: "Demo Bank",
    bankAccountNumber: "0001234501",
    bankIfsc: "NGBK0000123",
    taxId: "TAX-0001",
    nationalId: "NID-0001",
  };

  it("keeps only the last four characters of a masked value", () => {
    expect(maskSensitive("0001234501")).toMatch(/4501$/);
    expect(maskSensitive("0001234501")).not.toContain("000123");
    expect(maskSensitive(null)).toBeNull();
  });

  it("shows sensitive fields to the employee and to HRMS admins", () => {
    const self = user({ id: "self-user" });
    const admin = user({ memberships: [{ module: "HRMS", role: "ADMIN" }] });

    expect(canViewEmployeeSensitive(self, employee)).toBe(true);
    expect(canViewEmployeeSensitive(admin, employee)).toBe(true);
  });

  it("masks sensitive fields for a leader viewing a report", () => {
    const leader = user({ memberships: [{ module: "HRMS", role: "TEAM_LEADER" }] });
    expect(canViewEmployeeSensitive(leader, employee)).toBe(false);

    const serialized = serializeEmployee(employee, false);
    expect(serialized.sensitiveMasked).toBe(true);
    expect(serialized.bankAccountNumber).toBe(maskSensitive(employee.bankAccountNumber));
    expect(serialized.taxId).not.toBe(employee.taxId);
    expect(serialized.bankName).not.toBe(employee.bankName);
  });

  it("leaves sensitive fields intact for the employee themselves", () => {
    const serialized = serializeEmployee(employee, true);
    expect(serialized.sensitiveMasked).toBe(false);
    expect(serialized.bankAccountNumber).toBe(employee.bankAccountNumber);
    expect(serialized.taxId).toBe(employee.taxId);
  });
});

describe("email access rules", () => {
  const email = {
    teamId: "t1",
    assigneeId: "u1",
    team: { leaderId: "u1" },
  };

  it("lets admins read every email", () => {
    const admin = user({ memberships: [{ module: "CRM", role: "ADMIN" }] });
    expect(canViewEmail(admin, email)).toBe(true);
    expect(canAssignEmail(admin, email)).toBe(true);
  });

  it("lets a leader read and label only their team's email", () => {
    const leader = user({ memberships: [{ module: "CRM", role: "TEAM_LEADER" }] });
    expect(canViewEmail(leader, email)).toBe(true);
    expect(canLabelEmail(leader, email)).toBe(true);
    expect(canViewEmail(leader, { ...email, team: { leaderId: "other" } })).toBe(false);
  });

  it("lets a member read only email assigned to them", () => {
    const member = user({ memberships: [{ module: "CRM", role: "MEMBER" }] });
    expect(canViewEmail(member, email)).toBe(true);
    expect(canViewEmail(member, { ...email, assigneeId: "someone-else" })).toBe(false);
    expect(canLabelEmail(member, email)).toBe(false);
  });
});
