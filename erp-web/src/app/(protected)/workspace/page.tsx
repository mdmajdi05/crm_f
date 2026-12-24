"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  canAccessModule,
  getAccessibleModules,
  MODULE_META,
  type WorkspaceKey,
} from "@/lib/navigation";
import { useCurrentUser } from "@/lib/use-current-user";

function resolveTarget(me: ReturnType<typeof useCurrentUser>["me"]): string {
  if (typeof window !== "undefined") {
    const saved = window.localStorage.getItem(me.id ? `erp.lastModule.${me.id}` : "erp.lastModule");
    if (
      saved &&
      (saved === "CRM" || saved === "CMS" || saved === "HRMS" || saved === "ADMIN") &&
      canAccessModule(me, saved as WorkspaceKey)
    ) {
      return MODULE_META[saved as WorkspaceKey].defaultPath;
    }
  }
  const first = getAccessibleModules(me)[0];
  return first ? MODULE_META[first].defaultPath : "/";
}

export default function WorkspaceIndexPage() {
  const router = useRouter();
  const currentUser = useCurrentUser();

  useEffect(() => {
    router.replace(resolveTarget(currentUser.me));
  }, [currentUser.me, router]);

  return (
    <div className="flex items-center gap-3 py-16 text-sm text-muted" role="status">
      <span
        className="size-4 animate-spin rounded-full border-2 border-line border-t-[var(--ds-accent)]"
        aria-hidden="true"
      />
      Opening your workspace…
    </div>
  );
}
