"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getWorkspaceNav } from "@/lib/navigation";
import { useCurrentUser } from "@/lib/use-current-user";

export default function CrmIndexPage() {
  const router = useRouter();
  const currentUser = useCurrentUser();

  useEffect(() => {
    const first = getWorkspaceNav(currentUser.me, "CRM")[0];
    router.replace(first?.href ?? "/");
  }, [currentUser.me, router]);

  return (
    <div className="flex items-center gap-3 py-16 text-sm text-muted" role="status">
      <span
        className="size-4 animate-spin rounded-full border-2 border-line border-t-[var(--ds-accent)]"
        aria-hidden="true"
      />
      Opening CRM…
    </div>
  );
}
