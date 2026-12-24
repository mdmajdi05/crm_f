import type { SessionUser } from "@/lib/auth";
import { ApiError } from "@/lib/handler";
import { isCmsAdmin } from "@/lib/rbac";

/** Every CMS route requires a CMS ADMIN membership; the super-admin passes. */
export function requireCms(actor: SessionUser): void {
  if (!isCmsAdmin(actor)) throw new ApiError(403, "FORBIDDEN");
}
