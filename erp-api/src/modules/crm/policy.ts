import type { SessionUser } from "@/lib/auth";
import { ApiError } from "@/lib/handler";
import { isCmsAdmin, isCrmAdmin, isCrmMember, isCrmTeamLeader, requireModule } from "@/lib/rbac";

export function requireCrm(user: SessionUser): void {
  requireModule(user, "CRM");
  if (!isCrmAdmin(user) && !isCrmTeamLeader(user) && !isCrmMember(user)) {
    throw new ApiError(403, "FORBIDDEN");
  }
}

export function requireCrmAdmin(user: SessionUser): void {
  if (!isCrmAdmin(user)) throw new ApiError(403, "FORBIDDEN");
}

export function requireCrmStaff(user: SessionUser): void {
  if (!isCrmAdmin(user) && !isCrmTeamLeader(user)) throw new ApiError(403, "FORBIDDEN");
}

export function requireCrmDashboard(user: SessionUser): void {
  requireCrm(user);
}

export function requireCms(user: SessionUser): void {
  if (!isCmsAdmin(user)) throw new ApiError(403, "FORBIDDEN");
}

interface TeamOwnership {
  adminId: string;
  leaderId: string;
  isActive: boolean;
}

/** CRM admins and super-admins manage every team; deactivated teams cannot be edited. */
export function assertCanManageTeam(
  actor: SessionUser,
  team: TeamOwnership,
  options: { requireActive?: boolean } = {},
): void {
  if (!actor.isSuperAdmin) {
    if (!isCrmAdmin(actor)) throw new ApiError(403, "FORBIDDEN");
  }
  if (options.requireActive && !team.isActive) throw new ApiError(409, "TEAM_INACTIVE");
}

export function canViewTeam(actor: SessionUser, team: TeamOwnership): boolean {
  if (actor.isSuperAdmin || isCrmAdmin(actor)) return true;
  if (isCrmTeamLeader(actor)) return team.leaderId === actor.id;
  return false;
}
