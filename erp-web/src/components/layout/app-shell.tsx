"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { getModuleForPath } from "@/lib/navigation";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setSidebarCollapsed } from "@/store/ui-slice";
import { CommandPalette } from "./command-palette";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { WorkspaceHeader } from "./workspace-header";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector((state) => state.ui.sidebarCollapsed);
  const activeModule = getModuleForPath(pathname);

  useEffect(() => {
    const saved = window.localStorage.getItem("erp.sidebarCollapsed") === "1";
    dispatch(setSidebarCollapsed(saved));
  }, [dispatch]);

  return (
    <div
      data-module={activeModule?.toLowerCase() ?? "neutral"}
      className="min-h-screen bg-canvas text-ink"
    >
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Sidebar />
      <div
        className={cn(
          "flex min-h-screen flex-col transition-[padding] duration-200 ease-out",
          collapsed ? "lg:pl-[76px]" : "lg:pl-[264px]",
        )}
      >
        <Topbar />
        <WorkspaceHeader />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1480px] flex-1 px-4 pb-10 pt-6 focus:outline-none sm:px-6 lg:px-8 lg:pt-7"
        >
          {children}
        </main>
        <footer className="mx-auto w-full max-w-[1480px] px-4 pb-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-1.5 border-t border-line pt-4 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>
              <span className="font-semibold text-ink">{APP_NAME}</span>
              <span className="mx-1.5 text-line-strong">/</span>
              {APP_TAGLINE}
            </p>
            <p>Internal operations system</p>
          </div>
        </footer>
      </div>
      <CommandPalette />
    </div>
  );
}
