"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import { useGetCurrentUserQuery } from "@/store/api";

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { isLoading, isError, error, refetch } = useGetCurrentUserQuery();
  const status = error && typeof error === "object" && "status" in error ? error.status : undefined;

  useEffect(() => {
    if (isError && status === 401) {
      try {
        sessionStorage.setItem(
          "erp.flash",
          "Your session ended. Sign in again to continue where you left off.",
        );
      } catch {
        // Storage may be unavailable in private browsing; the redirect still works.
      }
      router.replace("/login");
    }
  }, [isError, router, status]);

  if (isLoading || (isError && status === 401)) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas px-4">
        <div className="flex flex-col items-center gap-4" role="status" aria-live="polite">
          <span className="flex size-11 items-center justify-center rounded-xl bg-sidebar font-display text-xl font-semibold text-sidebar-ink">
            {APP_NAME.slice(0, 1)}
          </span>
          <span className="inline-flex items-center gap-2.5 text-sm text-muted">
            <span
              className="size-3.5 animate-spin rounded-full border-2 border-line border-t-[var(--ds-accent)]"
              aria-hidden="true"
            />
            Checking your session…
          </span>
        </div>
      </main>
    );
  }
  if (isError) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas px-4">
        <div
          role="alert"
          className="w-full max-w-md rounded-xl border border-line bg-surface p-6 text-center shadow-card"
        >
          <span className="mx-auto flex size-10 items-center justify-center rounded-lg border border-danger-100 bg-danger-50 text-danger-600">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl text-ink">We could not load your account</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Check the API and database connection, then try again.
          </p>
          <Button
            className="mt-5"
            variant="outline"
            onClick={() => void refetch()}
            icon={<RotateCcw className="size-4" aria-hidden="true" />}
          >
            Try again
          </Button>
        </div>
      </main>
    );
  }
  return <AppShell>{children}</AppShell>;
}
