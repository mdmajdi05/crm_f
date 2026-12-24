"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { getModuleForPath, getWorkspaceNav, MODULE_META } from "@/lib/navigation";
import { useCurrentUser } from "@/lib/use-current-user";

function isCurrent(pathname: string, href: string, root: boolean): boolean {
  if (root) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function WorkspaceHeader() {
  const pathname = usePathname();
  const currentUser = useCurrentUser();
  const moduleKey = getModuleForPath(pathname);
  if (!moduleKey) return null;

  const meta = MODULE_META[moduleKey];
  const Icon = meta.icon;
  const items = getWorkspaceNav(currentUser.me, moduleKey);

  return (
    <section aria-label={`${meta.label} workspace`} className="border-b border-line bg-surface">
      <div className="mx-auto w-full max-w-[1480px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2 pt-3.5">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <Icon className="size-4 text-[var(--ds-accent)]" aria-hidden="true" />
            {meta.homeLabel}
          </span>
          <span className="hidden h-3.5 w-px bg-line sm:block" aria-hidden="true" />
          <p className="hidden text-xs text-muted md:block">{meta.description}</p>
          <Link
            href="/"
            className="ml-auto text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            All modules
          </Link>
        </div>
        {items.length > 0 ? (
          <nav
            aria-label={`${meta.label} sections`}
            className="scrollbar-thin -mb-px flex gap-1 overflow-x-auto"
          >
            {items.map((item) => {
              const root = item.href === meta.href;
              const active = isCurrent(pathname, item.href, root);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "shrink-0 border-b-2 px-3 py-2 text-[13px] font-medium transition-colors duration-150",
                    active
                      ? "border-[var(--ds-accent)] text-ink"
                      : "border-transparent text-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
    </section>
  );
}
