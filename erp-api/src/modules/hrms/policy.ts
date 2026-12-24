import type { Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { hasModule, isHrmsAdmin, isHrmsLeader } from "@/lib/rbac";

export function requireHrms(actor: SessionUser): void {
  if (!hasModule(actor, "HRMS")) throw new ApiError(403, "FORBIDDEN");
}

export function requireHrmsAdmin(actor: SessionUser): void {
  requireHrms(actor);
  if (!isHrmsAdmin(actor)) throw new ApiError(403, "FORBIDDEN");
}

export function requireHrmsApprover(actor: SessionUser): void {
  requireHrms(actor);
  if (!isHrmsAdmin(actor) && !isHrmsLeader(actor)) throw new ApiError(403, "FORBIDDEN");
}

export interface ActorEmployee {
  id: string;
  managerId: string | null;
  status: string;
}

export async function actorEmployee(actor: SessionUser): Promise<ActorEmployee | null> {
  if (!actor.id) return null;
  return prisma.hrEmployee.findFirst({
    where: { userId: actor.id, deletedAt: null },
    select: { id: true, managerId: true, status: true },
  });
}

/**
 * Returns the set of HR employee ids the actor may read. Admins see everyone;
 * leaders see themselves and direct reports; members only see their own linked
 * employee record. Services turn these into Prisma where filters.
 */
export async function visibleEmployeeIds(actor: SessionUser): Promise<string[] | "ALL"> {
  requireHrms(actor);
  if (isHrmsAdmin(actor)) return "ALL";

  const self = await actorEmployee(actor);
  if (!self) return [];

  if (isHrmsLeader(actor)) {
    const reports = await prisma.hrEmployee.findMany({
      where: { managerId: self.id, deletedAt: null },
      select: { id: true },
    });
    return [self.id, ...reports.map((report) => report.id)];
  }

  return [self.id];
}

export async function employeeScope(actor: SessionUser): Promise<Prisma.HrEmployeeWhereInput> {
  const ids = await visibleEmployeeIds(actor);
  return ids === "ALL" ? {} : { id: { in: ids } };
}

export async function assertEmployeeAccess(actor: SessionUser, employeeId: string): Promise<void> {
  const ids = await visibleEmployeeIds(actor);
  if (ids === "ALL") return;
  if (!ids.includes(employeeId)) throw new ApiError(404, "NOT_FOUND");
}

/** Employees may act on themselves; HR admins and leaders may act on visible employees. */
export async function assertCanManageEmployeeRecord(
  actor: SessionUser,
  employee: { id: string; userId: string | null },
): Promise<void> {
  if (isHrmsAdmin(actor)) return;
  if (employee.userId && employee.userId === actor.id) return;
  const ids = await visibleEmployeeIds(actor);
  if (ids !== "ALL" && ids.includes(employee.id) && isHrmsLeader(actor)) return;
  throw new ApiError(403, "FORBIDDEN");
}

/** Only HR admins (or the linked user) can read sensitive bank/tax/ID numbers. */
export function canSeeSensitive(actor: SessionUser, employee: { userId: string | null }): boolean {
  return isHrmsAdmin(actor) || (employee.userId !== null && employee.userId === actor.id);
}
