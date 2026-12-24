"use client";

import { ChevronRight, PanelLeftClose, PanelLeftOpen, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Drawer } from "@/components/ui/drawer";
import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/cn";
import {
  getModuleForPath,
  getWorkspaceNav,
  LAUNCHER_LINK,
  MODULE_META,
  type NavItem,
} from "@/lib/navigation";
import { useCurrentUser } from "@/lib/use-current-user";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setSidebarCollapsed, setSidebarOpen } from "@/store/ui-slice";
import { SidebarModuleSwitcher } from "./module-switcher";

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/workspace/hrms") return pathname === href;
  if (href === "/workspace/cms") {
    return pathname === href || pathname.startsWith("/workspace/cms/websites");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavRow({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = isActivePath(pathname, item.href);
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(
        "group/nav relative flex h-10 items-center gap-2.5 rounded-xl px-2 text-[13px] font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
        collapsed && "justify-center px-0",
        active
          ? "bg-sidebar-ink text-sidebar shadow-[0_14px_28px_-16px_rgba(0,0,0,0.95)]"
          : "text-sidebar-muted hover:translate-x-0.5 hover:bg-white/[0.06] hover:text-sidebar-ink",
      )}
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-lg transition-all duration-200",
          active
            ? "bg-[var(--sb-tile-bg)] text-[var(--sb-tile-ink)] shadow-xs"
            : "bg-white/[0.045] text-sidebar-muted group-hover/nav:bg-white/[0.09] group-hover/nav:text-sidebar-ink",
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>
      {collapsed ? null : (
        <>
          <span className="truncate">{item.label}</span>
          {active ? (
            <span
              className="ml-auto size-1.5 shrink-0 rounded-full bg-[var(--sb-tile-ink)]"
              aria-hidden="true"
            />
          ) : null}
        </>
      )}
    </Link>
  );
}

function SidebarPanel({ mobile = false, onClose }: { mobile?: boolean; onClose?: () => void }) {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const sidebarCollapsed = useAppSelector((state) => state.ui.sidebarCollapsed);
  const collapsed = mobile ? false : sidebarCollapsed;
  const activeModule = getModuleForPath(pathname);
  const moduleNav = activeModule ? getWorkspaceNav(currentUser.me, activeModule) : [];

  useEffect(() => {
    if (mobile) return;
    if (pathname) dispatch(setSidebarOpen(false));
  }, [dispatch, mobile, pathname]);

  function collapse() {
    const next = !collapsed;
    dispatch(setSidebarCollapsed(next));
    window.localStorage.setItem("erp.sidebarCollapsed", next ? "1" : "0");
  }

  return (
    <div
      className="sidebar-panel flex h-full flex-col text-sidebar-ink"
      data-sidebar-module={activeModule?.toLowerCase() ?? "neutral"}
    >
      <div
        className={cn(
          "relative flex h-16 shrink-0 items-center border-b border-white/[0.08]",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        <Link
          href="/"
          onClick={onClose}
          className="group flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          aria-label={`${APP_NAME} module launcher`}
        >
          <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-ink font-display text-xl font-semibold leading-none text-sidebar shadow-[0_12px_22px_-14px_rgba(0,0,0,0.95)] transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105">
            {APP_NAME.slice(0, 1)}
            <span
              className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-sidebar bg-[var(--sb-accent-line)] transition-colors duration-300"
              aria-hidden="true"
            />
          </span>
          {collapsed ? null : (
            <span className="min-w-0">
              <span className="block truncate font-display text-[15px] font-semibold leading-tight tracking-tight text-sidebar-ink">
                {APP_NAME}
              </span>
              <span className="mt-0.5 block truncate text-[11px] leading-none text-sidebar-muted">
                Operations workspace
              </span>
            </span>
          )}
        </Link>
        {mobile ? (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-sidebar-muted transition-colors hover:bg-white/10 hover:text-sidebar-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            aria-label="Close navigation"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className={cn("relative z-50 shrink-0", collapsed ? "px-2 pt-3" : "px-3 pt-3")}>
        <SidebarModuleSwitcher collapsed={collapsed} onNavigate={onClose} />
      </div>

      <nav
        aria-label="Primary navigation"
        className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-2 pt-4"
      >
        {activeModule && moduleNav.length > 0 ? (
          <div>
            <div className="mb-2 flex items-center justify-between px-2">
              {collapsed ? (
                <span className="mx-auto h-px w-6 bg-white/10" aria-hidden="true" />
              ) : (
                <>
                  <p className="text-[11px] font-medium text-sidebar-muted">
                    {MODULE_META[activeModule].label} workspace
                  </p>
                  <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-sidebar-muted">
                    {moduleNav.length}
                  </span>
                </>
              )}
            </div>
            <ul className="space-y-1">
              {moduleNav.map((item) => (
                <li key={item.href}>
                  <NavRow item={item} collapsed={collapsed} onNavigate={onClose} />
                </li>
              ))}
            </ul>
          </div>
        ) : activeModule ? null : (
          <div>
            {collapsed ? (
              <span className="mx-auto mb-2 block h-px w-6 bg-white/10" aria-hidden="true" />
            ) : (
              <p className="mb-2 px-2 text-[11px] font-medium text-sidebar-muted">Launcher</p>
            )}
            <ul className="space-y-1">
              <li>
                <NavRow item={LAUNCHER_LINK} collapsed={collapsed} onNavigate={onClose} />
              </li>
            </ul>
          </div>
        )}

        <div className="mt-6">
          {collapsed ? (
            <span className="mx-auto mb-2 block h-px w-6 bg-white/10" aria-hidden="true" />
          ) : (
            <p className="mb-2 px-2 text-[11px] font-medium text-sidebar-muted">Account</p>
          )}
          <ul className="space-y-1">
            <li>
              <NavRow
                item={{ label: "Profile", href: "/profile", icon: UserRound }}
                collapsed={collapsed}
                onNavigate={onClose}
              />
            </li>
          </ul>
        </div>
      </nav>

      <div className="relative shrink-0 border-t border-white/[0.08] bg-black/10 p-3 backdrop-blur-[2px]">
        {mobile ? null : (
          <button
            type="button"
            onClick={collapse}
            className={cn(
              "group mb-2 flex h-9 w-full items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.035] px-2.5 text-xs font-medium text-sidebar-muted transition-all duration-200 hover:border-white/15 hover:bg-white/[0.07] hover:text-sidebar-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 active:scale-[0.98]",
              collapsed && "justify-center px-0",
            )}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            title={collapsed ? "Expand navigation" : "Collapse navigation"}
          >
            {collapsed ? (
              <PanelLeftOpen
                className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            ) : (
              <>
                <PanelLeftClose
                  className="size-4 transition-transform duration-200 group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
                <span>Collapse menu</span>
              </>
            )}
          </button>
        )}
        <Link
          href="/profile"
          onClick={onClose}
          title={collapsed ? currentUser.me.name : undefined}
          className={cn(
            "group flex items-center gap-2.5 rounded-xl border border-transparent p-2 transition-all duration-200 hover:border-white/10 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
            collapsed && "justify-center p-1.5",
          )}
        >
          <Avatar name={currentUser.me.name || "User"} size="sm" />
          {collapsed ? null : (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-sidebar-ink">
                  {currentUser.me.name}
                </span>
                <span className="mt-0.5 block truncate text-[11px] leading-none text-sidebar-muted">
                  {currentUser.label}
                </span>
              </span>
              <ChevronRight
                className="size-3.5 shrink-0 text-sidebar-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-sidebar-ink"
                aria-hidden="true"
              />
            </>
          )}
        </Link>
      </div>
    </div>
  );
}

export function Sidebar() {
  const dispatch = useAppDispatch();
  const open = useAppSelector((state) => state.ui.sidebarOpen);
  const collapsed = useAppSelector((state) => state.ui.sidebarCollapsed);

  return (
    <>
      <aside
        aria-label="Main navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden border-r border-white/10 shadow-[12px_0_40px_-28px_rgba(0,0,0,0.7)] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:block",
          collapsed ? "w-[76px]" : "w-[264px]",
        )}
      >
        <SidebarPanel />
      </aside>
      <Drawer
        open={open}
        onClose={() => dispatch(setSidebarOpen(false))}
        title="Navigation"
        side="left"
        hideHeader
        scrollable={false}
        className="border-0 bg-sidebar"
      >
        <SidebarPanel mobile onClose={() => dispatch(setSidebarOpen(false))} />
      </Drawer>
    </>
  );
}
