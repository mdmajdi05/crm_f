"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { canAccessModule, getModuleForPath, MODULE_META } from "@/lib/navigation";
import { useCurrentUser } from "@/lib/use-current-user";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const currentUser = useCurrentUser();
  const moduleKey = getModuleForPath(pathname);
  const allowed = moduleKey ? canAccessModule(currentUser.me, moduleKey) : true;

  useEffect(() => {
    if (!moduleKey || !allowed || typeof window === "undefined") return;
    const key = currentUser.me.id ? `erp.lastModule.${currentUser.me.id}` : "erp.lastModule";
    window.localStorage.setItem(key, moduleKey);
  }, [allowed, currentUser.me.id, moduleKey]);

  if (moduleKey && !allowed) {
    const meta = MODULE_META[moduleKey];
    return (
      <AccessDenied
        title={`${meta.label} is not available to your role`}
        description="Your account does not include access to this workspace. Switch to a module you have been granted, or ask an administrator to review your permissions."
      />
    );
  }

  return <>{children}</>;
}
