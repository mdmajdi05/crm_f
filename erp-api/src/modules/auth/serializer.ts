import type { Role } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth";
import { permissionsFor, roleIn } from "@/lib/rbac";

export type FrontendRole = "SUPER_ADMIN" | "ADMIN" | "DEVELOPER" | "TEAM_LEADER" | "MEMBER";

export function serializeMe(user: SessionUser) {
  const crmRole = roleIn(user, "CRM");
  const cmsRole = roleIn(user, "CMS");
  const hrmsRole = roleIn(user, "HRMS");

  const modules: string[] = [];
  if (user.isSuperAdmin) {
    modules.push("HRMS", "CMS", "CRM");
  } else {
    for (const membership of user.memberships) {
      if (!modules.includes(membership.module)) modules.push(membership.module);
    }
  }

  const role = deriveRole(user, crmRole, cmsRole, hrmsRole);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? undefined,
    avatarUrl: user.avatarUrl ?? undefined,
    isSuperAdmin: user.isSuperAdmin,
    isDeveloper: user.isDeveloper,
    memberships: user.memberships,
    role,
    modules,
    permissions: permissionsFor(user),
    teamId: user.teamId,
  };
}

function deriveRole(
  user: SessionUser,
  crmRole: Role | undefined,
  cmsRole: Role | undefined,
  hrmsRole: Role | undefined,
): FrontendRole {
  if (user.isSuperAdmin) return "SUPER_ADMIN";
  if (crmRole === "ADMIN" || cmsRole === "ADMIN" || hrmsRole === "ADMIN") return "ADMIN";
  if (user.isDeveloper) return "DEVELOPER";
  if (crmRole === "TEAM_LEADER" || hrmsRole === "TEAM_LEADER") return "TEAM_LEADER";
  return "MEMBER";
}
