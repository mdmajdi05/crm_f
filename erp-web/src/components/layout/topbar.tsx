"use client";

import {
  Bell,
  CheckCircle2,
  ChevronRight,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useMemo } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownItem, DropdownLabel, DropdownSeparator } from "@/components/ui/dropdown";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { scopeEmails, scopeTasks } from "@/lib/crm";
import { getModuleForPath, getWorkspaceNav, MODULE_META, type NavItem } from "@/lib/navigation";
import { can, canAny } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import { useGetEmailsQuery, useGetTasksQuery, useLogoutMutation } from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast, setCommandOpen, setSidebarOpen } from "@/store/ui-slice";
import { ModuleSwitcher } from "./module-switcher";

interface Crumb {
  label: string;
  href?: string;
}

const DETAIL_LABELS: Record<string, string> = {
  emails: "Email",
  teams: "Team",
  employees: "Employee",
  websites: "Website",
  profile: "Profile",
};

function bestNavMatch(nav: NavItem[], pathname: string): NavItem | null {
  let best: NavItem | null = null;
  for (const item of nav) {
    const matches = pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (matches && (!best || item.href.length > best.href.length)) best = item;
  }
  return best;
}

function buildCrumbs(pathname: string, me: ReturnType<typeof useCurrentUser>["me"]): Crumb[] {
  if (pathname === "/") return [{ label: "All modules" }];
  if (pathname === "/profile") {
    return [{ label: "All modules", href: "/" }, { label: "Profile" }];
  }
  const moduleKey = getModuleForPath(pathname);
  if (!moduleKey) {
    const segment = pathname.split("/").filter(Boolean).at(-1);
    return [
      { label: "All modules", href: "/" },
      { label: segment ? segment.replace(/-/g, " ") : "Workspace" },
    ];
  }
  const meta = MODULE_META[moduleKey];
  const nav = getWorkspaceNav(me, moduleKey);
  const match = bestNavMatch(nav, pathname);
  const crumbs: Crumb[] = [{ label: "All modules", href: "/" }];

  if (match) {
    crumbs.push({ label: meta.label, href: meta.defaultPath });
    if (match.href !== meta.href) crumbs.push({ label: match.label, href: match.href });
  } else {
    crumbs.push({ label: meta.label, href: meta.defaultPath });
  }

  if (match) {
    const rest = pathname.slice(match.href.length).split("/").filter(Boolean);
    if (rest.length > 0) {
      const detailKey = rest[0] === match.href.split("/").at(-1) ? rest[1] : rest[0];
      const detail = detailKey ? DETAIL_LABELS[detailKey] : undefined;
      if (detail) crumbs.push({ label: detail });
    }
  }
  return crumbs;
}

const iconButton =
  "relative flex size-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-focus)]";

function Breadcrumbs({ pathname }: { pathname: string }) {
  const currentUser = useCurrentUser();
  const crumbs = buildCrumbs(pathname, currentUser.me);

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-[13px]">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          const showOnMobile = last || index === crumbs.length - 2;
          return (
            <li
              key={`${crumb.label}-${crumb.href ?? "current"}`}
              className={cn(
                "min-w-0 items-center gap-1.5",
                showOnMobile ? "flex" : "hidden sm:flex",
                last && "flex",
              )}
            >
              {index > 0 ? (
                <ChevronRight className="size-3.5 shrink-0 text-line-strong" aria-hidden="true" />
              ) : null}
              {crumb.href && !last ? (
                <a
                  href={crumb.href}
                  className="truncate text-muted transition-colors hover:text-ink"
                >
                  {crumb.label}
                </a>
              ) : (
                <span
                  aria-current={last ? "page" : undefined}
                  className={cn("truncate", last ? "font-semibold text-ink" : "text-muted")}
                >
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Topbar() {
  const currentUser = useCurrentUser();
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [logout] = useLogoutMutation();

  const canViewEmails = can(currentUser.me, "crm.emails.view");
  const canViewTasks = can(currentUser.me, "crm.tasks.view");
  const { data: taskData = [] } = useGetTasksQuery(undefined, { skip: !canViewTasks });
  const { data: emailData = [] } = useGetEmailsQuery(undefined, { skip: !canViewEmails });

  const notifications = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      href: string;
      tone: "warn" | "info";
    }> = [];
    if (canViewEmails) {
      const unreviewed = scopeEmails(emailData, currentUser.me).filter(
        (email) => email.label === "UNREVIEWED",
      ).length;
      if (unreviewed > 0) {
        items.push({
          id: "unreviewed",
          title: `${unreviewed} email${unreviewed === 1 ? "" : "s"} awaiting review`,
          detail: "Label as valid or spam",
          href: "/workspace/crm/emails?label=UNREVIEWED",
          tone: "warn",
        });
      }
    }
    if (canViewTasks) {
      const open = scopeTasks(taskData, currentUser.me)
        .filter((task) => task.status !== "DONE")
        .slice(0, 3);
      for (const task of open) {
        items.push({
          id: `task-${task.id}`,
          title: task.title,
          detail: task.dueDate
            ? `Due ${new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(new Date(task.dueDate))}`
            : "Open task",
          href: "/workspace/crm/tasks",
          tone: "info",
        });
      }
    }
    return items;
  }, [canViewEmails, canViewTasks, currentUser.me, emailData, taskData]);

  const showAdminLink = canAny(currentUser.me, ["users.manage", "crm.users.manage"]);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/92 backdrop-blur-md supports-[backdrop-filter]:bg-surface/80">
      <div className="flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Open navigation"
          onClick={() => dispatch(setSidebarOpen(true))}
        >
          <Menu className="size-5" aria-hidden="true" />
        </Button>

        <span className="min-w-0 flex-1 truncate font-display text-base font-semibold text-ink sm:hidden">
          {APP_NAME.split(/\s+/)[0]}
        </span>
        <div className="hidden min-w-0 flex-1 sm:block">
          <Breadcrumbs pathname={pathname} />
        </div>

        <button
          type="button"
          onClick={() => dispatch(setCommandOpen(true))}
          className="hidden h-9 items-center gap-2 rounded-lg border border-line bg-subtle px-3 text-xs text-muted transition-colors hover:border-line-strong hover:text-ink md:flex lg:w-64"
          aria-label="Search screens and inbox"
        >
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="flex-1 truncate text-left">Search screens and inbox</span>
          <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[10px] font-semibold text-muted">
            ⌘K
          </kbd>
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Search screens and inbox"
          onClick={() => dispatch(setCommandOpen(true))}
        >
          <Search className="size-4" aria-hidden="true" />
        </Button>

        <ModuleSwitcher />
        <ThemeToggle />

        <Dropdown
          ariaLabel="Notifications"
          align="right"
          buttonClassName={iconButton}
          menuClassName="w-[min(20rem,calc(100vw-2rem))] p-1.5"
          label={
            <>
              <Bell className="size-4" aria-hidden="true" />
              {notifications.length > 0 ? (
                <span
                  className="absolute right-2 top-2 size-2 rounded-full bg-[var(--ds-solid)] ring-2 ring-surface"
                  aria-hidden="true"
                />
              ) : null}
            </>
          }
        >
          {(close) => (
            <>
              <DropdownLabel>Notifications</DropdownLabel>
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
                  <span className="flex size-9 items-center justify-center rounded-full border border-line bg-subtle text-muted">
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  </span>
                  <p className="text-xs text-muted">You are all caught up.</p>
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {notifications.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          close();
                          router.push(item.href);
                        }}
                        className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-subtle"
                      >
                        <span
                          className={cn(
                            "mt-1.5 size-1.5 shrink-0 rounded-full",
                            item.tone === "warn" ? "bg-warning-600" : "bg-[var(--ds-accent)]",
                          )}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-ink">
                            {item.title}
                          </span>
                          <span className="block text-[11px] text-muted">{item.detail}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Dropdown>

        <Dropdown
          ariaLabel="Account menu"
          align="right"
          buttonClassName="flex h-9 items-center gap-2 rounded-lg px-1 text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-focus)]"
          menuClassName="w-64"
          label={
            <>
              <Avatar name={currentUser.me.name || "User"} size="sm" />
              <span className="hidden min-w-0 text-left xl:block">
                <span className="block max-w-28 truncate text-xs font-semibold text-ink">
                  {currentUser.me.name || "Account"}
                </span>
              </span>
            </>
          }
        >
          {(close) => (
            <>
              <div className="flex items-center gap-3 px-3 py-2.5">
                <Avatar name={currentUser.me.name || "User"} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {currentUser.me.name || "Account"}
                  </p>
                  <p className="truncate text-[11px] text-muted">{currentUser.me.email}</p>
                </div>
              </div>
              <DropdownSeparator />
              <DropdownItem
                onClick={() => {
                  close();
                  router.push("/profile");
                }}
              >
                <UserRound className="size-4 text-muted" aria-hidden="true" />
                Profile and security
              </DropdownItem>
              {showAdminLink ? (
                <DropdownItem
                  onClick={() => {
                    close();
                    router.push("/workspace/admin/users");
                  }}
                >
                  <ShieldCheck className="size-4 text-muted" aria-hidden="true" />
                  User management
                </DropdownItem>
              ) : null}
              <DropdownSeparator />
              <DropdownItem
                danger
                onClick={async () => {
                  close();
                  try {
                    await logout().unwrap();
                    router.replace("/login");
                  } catch {
                    dispatch(
                      pushToast({
                        tone: "error",
                        title: "Sign out failed",
                        description: "Please try again.",
                      }),
                    );
                  }
                }}
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </DropdownItem>
            </>
          )}
        </Dropdown>
      </div>
    </header>
  );
}
