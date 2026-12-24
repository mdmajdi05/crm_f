"use client";

import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import {
  canAccessModule,
  getAccessibleModules,
  MODULE_META,
  type WorkspaceKey,
} from "@/lib/navigation";
import { useCurrentUser } from "@/lib/use-current-user";

const ORDER: WorkspaceKey[] = ["HRMS", "CRM", "CMS", "ADMIN"];

const CAPABILITIES: Record<WorkspaceKey, string[]> = {
  HRMS: [
    "Employee records, documents and contracts",
    "Leave, attendance and approval queues",
    "Timesheets, shifts and payroll exports",
  ],
  CRM: [
    "Scoped lead inboxes and assignment",
    "Reply templates and lead pipeline",
    "Team tasks and conversion reporting",
  ],
  CMS: [
    "Websites, domains and mailboxes",
    "Product catalogue, brands and categories",
    "Blogs, pages and contact submissions",
  ],
  ADMIN: [
    "User accounts and invites",
    "Module memberships and access",
    "Roles and permission grants",
  ],
};

function salutation(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function ModuleLauncherPage() {
  const currentUser = useCurrentUser();
  const router = useRouter();
  const accessible = getAccessibleModules(currentUser.me);
  const [lastModule, setLastModule] = useState<WorkspaceKey | null>(null);

  useEffect(() => {
    const id = currentUser.me.id;
    if (!id) return;
    const saved = window.localStorage.getItem(`erp.lastModule.${id}`);
    if (
      saved &&
      (saved === "CRM" || saved === "CMS" || saved === "HRMS" || saved === "ADMIN") &&
      canAccessModule(currentUser.me, saved as WorkspaceKey)
    ) {
      setLastModule(saved as WorkspaceKey);
    } else {
      setLastModule(null);
    }
  }, [currentUser.me]);

  const firstName = currentUser.me.name ? currentUser.me.name.split(" ")[0] : "there";
  const lastMeta = lastModule ? MODULE_META[lastModule] : null;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-col gap-5 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h1 className="text-balance font-display text-4xl leading-[1.05] text-ink sm:text-5xl">
            {salutation()}, {firstName}.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Pick a workspace to begin. Navigation, data and available actions follow the access
            granted to your account.
          </p>
        </div>
        {lastMeta && lastModule ? (
          <div className="shrink-0">
            <Button
              variant="outline"
              onClick={() => router.push(MODULE_META[lastModule].defaultPath)}
              className="h-10"
            >
              Continue in {lastMeta.label}
            </Button>
          </div>
        ) : null}
      </header>

      <section aria-labelledby="workspaces-heading">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 id="workspaces-heading" className="font-display text-2xl text-ink">
            Workspaces
          </h2>
          <p className="text-xs text-muted">
            {accessible.length} of {ORDER.length} available
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {ORDER.map((key, index) => {
            const meta = MODULE_META[key];
            const Icon = meta.icon;
            const allowed = canAccessModule(currentUser.me, key);
            const isLast = lastModule === key;
            return (
              <article
                key={key}
                data-module={key.toLowerCase()}
                className={cn(
                  "flex flex-col overflow-hidden rounded-xl border bg-surface shadow-card",
                  allowed
                    ? "border-line transition-colors duration-200 hover:border-line-strong"
                    : "border-line/80 bg-subtle/60",
                )}
              >
                <div
                  className={cn(
                    "h-1 w-full shrink-0",
                    allowed ? "bg-[var(--ds-accent)]" : "bg-line",
                  )}
                  aria-hidden="true"
                />
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-lg",
                        allowed
                          ? "bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]"
                          : "bg-subtle text-muted",
                      )}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="flex items-center gap-2 text-[11px] font-medium text-muted">
                      {isLast ? (
                        <span className="rounded-full border border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] px-2 py-0.5 text-[var(--ds-accent)]">
                          Last opened
                        </span>
                      ) : null}
                      <span className="font-mono">{String(index + 1).padStart(2, "0")}</span>
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-2xl leading-tight text-ink">
                    {meta.label}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{meta.description}</p>

                  <ul className="mt-4 space-y-1.5 text-xs leading-relaxed text-muted">
                    {CAPABILITIES[key].map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span
                          className={cn(
                            "mt-1.5 size-1 shrink-0 rounded-full",
                            allowed ? "bg-[var(--ds-accent)]" : "bg-line-strong",
                          )}
                          aria-hidden="true"
                        />
                        {item}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6 flex flex-1 items-end pt-1">
                    {allowed ? (
                      <Button
                        variant={isLast ? "primary" : "outline"}
                        className="w-full"
                        onClick={() => router.push(meta.defaultPath)}
                      >
                        Open {meta.label}
                      </Button>
                    ) : (
                      <div className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-xs font-medium text-muted">
                        <Lock className="size-3.5" aria-hidden="true" />
                        No access for your role
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <p className="text-xs text-muted">
        Signed in as{" "}
        <span className="font-medium text-ink">{currentUser.me.name || currentUser.me.email}</span>
        {" · "}
        {currentUser.label}. Need another module? Ask an administrator to update your membership.
      </p>
    </div>
  );
}
