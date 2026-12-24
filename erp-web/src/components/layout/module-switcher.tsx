"use client";

import { Check, ChevronDown, LayoutGrid, Lock } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/cn";
import {
  canAccessModule,
  getModuleForPath,
  MODULE_META,
  type WorkspaceKey,
} from "@/lib/navigation";
import { useCurrentUser } from "@/lib/use-current-user";

type PickerVariant = "topbar" | "sidebar" | "collapsed";

const WORKSPACE_ORDER: WorkspaceKey[] = ["CRM", "CMS", "HRMS", "ADMIN"];

function useWorkspacePicker(onNavigate?: () => void) {
  const pathname = usePathname();
  const router = useRouter();
  const currentUser = useCurrentUser();
  const active = getModuleForPath(pathname);
  const [open, setOpen] = useState(false);
  const [openedPath, setOpenedPath] = useState(pathname);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  if (openedPath !== pathname) {
    setOpenedPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function select(href: string) {
    setOpen(false);
    onNavigate?.();
    router.push(href);
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ??
        [],
    );
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(currentIndex + 1 + items.length) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items.at(-1)?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    setOpen(true);
    window.setTimeout(() => {
      menuRef.current
        ?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
        ?.focus();
    }, 0);
  }

  return {
    pathname,
    active,
    currentUser,
    open,
    setOpen,
    containerRef,
    triggerRef,
    menuRef,
    select,
    handleMenuKeyDown,
    handleTriggerKeyDown,
  };
}

function WorkspaceMenuItems({
  pathname,
  me,
  activeModule,
  onSelect,
}: {
  pathname: string;
  me: ReturnType<typeof useCurrentUser>["me"];
  activeModule: WorkspaceKey | null;
  onSelect: (href: string) => void;
}) {
  const entries = [
    {
      key: "ALL",
      tone: "neutral",
      label: "All modules",
      description: "Module launcher",
      icon: LayoutGrid,
      href: "/",
      allowed: true,
      active: pathname === "/",
    },
    ...WORKSPACE_ORDER.map((key) => {
      const meta = MODULE_META[key];
      return {
        key,
        tone: key.toLowerCase(),
        label: meta.label,
        description: meta.description,
        icon: meta.icon,
        href: meta.defaultPath,
        allowed: canAccessModule(me, key),
        active: activeModule === key,
      };
    }),
  ];

  return (
    <div className="space-y-0.5">
      {entries.map((entry, index) => {
        const Icon = entry.icon;
        return (
          <button
            key={entry.key}
            type="button"
            role="menuitem"
            disabled={!entry.allowed}
            aria-current={entry.active ? "page" : undefined}
            data-workspace-tone={entry.tone}
            onClick={() => onSelect(entry.href)}
            style={{ animationDelay: `${45 + index * 38}ms` }}
            className={cn(
              "group/item flex w-full animate-picker-item items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-[background-color,transform,box-shadow] duration-200 disabled:cursor-not-allowed disabled:opacity-45",
              entry.active
                ? "bg-subtle ring-1 ring-[var(--ws-border)]"
                : "hover:translate-x-0.5 hover:bg-subtle",
              !entry.allowed && "hover:translate-x-0",
            )}
          >
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border shadow-xs transition-transform duration-200 group-hover/item:scale-105 group-hover/item:-rotate-2"
              style={{
                backgroundColor: "var(--ws-soft)",
                color: "var(--ws-accent)",
                borderColor: "var(--ws-border)",
              }}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold leading-tight text-ink">
                  {entry.label}
                </span>
                {entry.key !== "ALL" && entry.active ? (
                  <span
                    className="size-1.5 shrink-0 rounded-full bg-[var(--ws-accent)]"
                    aria-hidden="true"
                  />
                ) : null}
              </span>
              <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-muted">
                {entry.allowed ? entry.description : "Not available for your role"}
              </span>
            </span>
            {!entry.allowed ? (
              <Lock className="size-3.5 shrink-0 text-muted" aria-label="No access" />
            ) : entry.active ? (
              <span className="flex size-5 shrink-0 items-center justify-center text-[var(--ws-accent)]">
                <Check className="size-4" strokeWidth={2.5} aria-hidden="true" />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function WorkspacePicker({
  variant,
  onNavigate,
}: {
  variant: PickerVariant;
  onNavigate?: () => void;
}) {
  const {
    pathname,
    active,
    currentUser,
    open,
    setOpen,
    containerRef,
    triggerRef,
    menuRef,
    select,
    handleMenuKeyDown,
    handleTriggerKeyDown,
  } = useWorkspacePicker(onNavigate);
  const currentMeta = active ? MODULE_META[active] : null;
  const ActiveIcon = currentMeta?.icon ?? LayoutGrid;
  const accessibleCount = WORKSPACE_ORDER.filter((key) =>
    canAccessModule(currentUser.me, key),
  ).length;
  const sidebarLabel = `Switch workspace from ${currentMeta?.label ?? "All modules"}`;

  const sidebarToneStyle: CSSProperties = {
    backgroundColor: "var(--sb-tile-bg)",
    color: "var(--sb-tile-ink)",
  };

  return (
    <div ref={containerRef} className={cn("relative", variant === "topbar" && "shrink-0")}>
      {variant === "topbar" ? (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Switch module"
          onClick={() => setOpen((value) => !value)}
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            "group inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface pl-1.5 pr-2.5 text-xs font-semibold text-ink shadow-xs transition-all duration-200 hover:border-line-strong hover:shadow-card active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
            open && "border-line-strong shadow-card",
          )}
        >
          <span
            data-workspace-tone={active ? active.toLowerCase() : "neutral"}
            className="flex size-7 shrink-0 items-center justify-center rounded-lg border transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105"
            style={{
              backgroundColor: "var(--ws-soft)",
              color: "var(--ws-accent)",
              borderColor: "var(--ws-border)",
            }}
          >
            <ActiveIcon className="size-3.5" aria-hidden="true" />
          </span>
          <span className="hidden sm:inline">{currentMeta?.label ?? "Modules"}</span>
          <ChevronDown
            className={cn(
              "size-3.5 text-muted transition-transform duration-300",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
      ) : variant === "sidebar" ? (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={sidebarLabel}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            "group flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.055] p-2 text-left transition-all duration-200 hover:border-white/20 hover:bg-white/[0.085] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
            open && "border-white/25 bg-white/[0.095] shadow-[0_18px_34px_-22px_rgba(0,0,0,0.95)]",
          )}
        >
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 shadow-[0_10px_20px_-14px_rgba(0,0,0,0.9)] transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105"
            style={sidebarToneStyle}
          >
            <ActiveIcon className="size-[18px]" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold leading-tight text-sidebar-ink">
              {currentMeta?.label ?? "All modules"}
            </span>
            <span className="mt-1 block truncate text-[11px] leading-none text-sidebar-muted">
              Switch workspace
            </span>
          </span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-sidebar-muted transition-transform duration-300 group-hover:text-sidebar-ink",
              open && "rotate-180 text-sidebar-ink",
            )}
            aria-hidden="true"
          />
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={sidebarLabel}
          title={currentMeta?.label ?? "All modules"}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            "group relative mx-auto flex size-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.055] transition-all duration-200 hover:border-white/20 hover:bg-white/[0.095] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
            open && "border-white/25 bg-white/[0.1]",
          )}
        >
          <span
            className="flex size-9 items-center justify-center rounded-lg transition-transform duration-300 group-hover:scale-105"
            style={sidebarToneStyle}
          >
            <ActiveIcon className="size-4" aria-hidden="true" />
          </span>
          <span className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border border-sidebar bg-sidebar-ink text-sidebar shadow-sm">
            <ChevronDown
              className={cn("size-2.5 transition-transform duration-300", open && "rotate-180")}
              aria-hidden="true"
            />
          </span>
        </button>
      )}

      {open ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Workspaces"
          onKeyDown={handleMenuKeyDown}
          className={cn(
            "scrollbar-thin absolute z-50 max-h-[min(30rem,calc(100vh-6rem))] animate-picker-in overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-pop",
            variant === "topbar" &&
              "right-0 top-full mt-2 w-[min(21rem,calc(100vw-2rem))] origin-top-right",
            variant === "sidebar" &&
              "left-0 top-full mt-2 w-[min(21rem,calc(100vw-2rem))] origin-top-left",
            variant === "collapsed" && "left-full top-0 ml-4 w-[21rem] origin-top-left",
          )}
        >
          <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1">
            <span className="text-[11px] font-semibold text-muted">Workspaces</span>
            <span className="text-[10px] text-muted">{accessibleCount} available</span>
          </div>
          <WorkspaceMenuItems
            pathname={pathname}
            me={currentUser.me}
            activeModule={active}
            onSelect={select}
          />
        </div>
      ) : null}
    </div>
  );
}

export function ModuleSwitcher() {
  return <WorkspacePicker variant="topbar" />;
}

export function SidebarModuleSwitcher({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return <WorkspacePicker variant={collapsed ? "collapsed" : "sidebar"} onNavigate={onNavigate} />;
}
