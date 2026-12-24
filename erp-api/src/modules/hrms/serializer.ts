import type { SessionUser } from "@/lib/auth";

export function maskSensitive(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.length <= 4) return "••••";
  return `${"•".repeat(Math.min(8, Math.max(4, trimmed.length - 4)))}${trimmed.slice(-4)}`;
}

export interface EmployeeSensitiveShape {
  userId: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  taxId: string | null;
  nationalId: string | null;
}

export function canViewEmployeeSensitive(
  actor: SessionUser,
  employee: Pick<EmployeeSensitiveShape, "userId">,
): boolean {
  return (
    actor.isSuperAdmin ||
    (employee.userId !== null && employee.userId === actor.id) ||
    isAdminActor(actor)
  );
}

function isAdminActor(actor: SessionUser): boolean {
  return (
    actor.isSuperAdmin || actor.memberships.some((m) => m.module === "HRMS" && m.role === "ADMIN")
  );
}

export function serializeEmployee(employee: Record<string, unknown>, showSensitive: boolean) {
  const e = employee as EmployeeSensitiveShape & Record<string, unknown>;
  return {
    ...e,
    bankName: showSensitive ? e.bankName : e.bankName ? "••••" : null,
    bankAccountNumber: showSensitive ? e.bankAccountNumber : maskSensitive(e.bankAccountNumber),
    bankIfsc: showSensitive ? e.bankIfsc : maskSensitive(e.bankIfsc),
    taxId: showSensitive ? e.taxId : maskSensitive(e.taxId),
    nationalId: showSensitive ? e.nationalId : maskSensitive(e.nationalId),
    sensitiveMasked: !showSensitive,
  };
}
