"use client";

import { ArrowLeft, Globe } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/cn";
import { CMS_NAV } from "@/lib/navigation";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useGetBlogsQuery,
  useGetMailboxesQuery,
  useGetProductsQuery,
  useGetWebsiteQuery,
} from "@/store/api";

export function WebsiteWorkspace({ id, children }: { id: string; children: ReactNode }) {
  const currentUser = useCurrentUser();
  const pathname = usePathname();
  const { data: website, isLoading, isError } = useGetWebsiteQuery(id, { skip: !id });
  const { data: products = [] } = useGetProductsQuery(id, { skip: !id });
  const { data: blogs = [] } = useGetBlogsQuery(id, { skip: !id });
  const { data: mailboxes = [] } = useGetMailboxesQuery(id, { skip: !id });

  if (!can(currentUser.me, "cms.access")) {
    return (
      <AccessDenied
        title="CMS is not available"
        description="CMS screens need a CMS admin grant or super-admin access."
      />
    );
  }

  if (isLoading) return <p className="py-10 text-center text-sm text-muted">Loading website…</p>;
  if (isError)
    return (
      <p role="alert" className="py-10 text-center text-sm text-danger-700">
        Could not load website details.
      </p>
    );
  if (!website) {
    return (
      <EmptyState
        icon={Globe}
        title="Website not found"
        description="The site may have been removed from this workspace."
        action={
          <Link href="/workspace/cms">
            <Button variant="outline">Back to websites</Button>
          </Link>
        }
      />
    );
  }

  const counts: Record<string, number> = {
    products: products.length,
    blogs: blogs.length,
    mailboxes: mailboxes.length,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/workspace/cms">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Websites
          </Button>
        </Link>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-subtle text-[var(--ds-accent)]">
              {website.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={website.logoUrl}
                  alt={`${website.title} logo`}
                  className="size-12 bg-surface object-contain p-1"
                />
              ) : (
                <Globe className="size-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate font-display text-3xl leading-tight text-ink">
                  {website.title}
                </h1>
                <Badge tone={website.status === "LIVE" ? "success" : "warning"} dot>
                  {website.status.toLowerCase()}
                </Badge>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                <span className="font-medium text-[var(--ds-accent)]">{website.domain}</span>
                {website.metaDescription ? ` · ${website.metaDescription}` : ""}
              </p>
            </div>
          </div>
          <dl className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:justify-end">
            <div className="flex items-baseline gap-1.5">
              <dd className="font-semibold tabular-nums text-ink">{counts.products}</dd>
              <dt className="text-muted">products</dt>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dd className="font-semibold tabular-nums text-ink">{counts.blogs}</dd>
              <dt className="text-muted">blogs</dt>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dd className="font-semibold tabular-nums text-ink">{counts.mailboxes}</dd>
              <dt className="text-muted">mailboxes</dt>
            </div>
          </dl>
        </div>

        <nav
          aria-label="Website sections"
          className="scrollbar-thin flex gap-1 overflow-x-auto border-t border-line px-4"
        >
          {CMS_NAV.map((item) => {
            const href = `/workspace/cms/websites/${id}/${item.href}`;
            const active = pathname === href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-medium transition-colors",
                  active
                    ? "border-[var(--ds-accent)] text-ink"
                    : "border-transparent text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {item.label}
                {counts[item.href] ? (
                  <span
                    className={cn(
                      "rounded-md px-1.5 text-[10px] font-semibold tabular-nums",
                      active
                        ? "bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]"
                        : "bg-subtle text-muted",
                    )}
                  >
                    {counts[item.href]}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      {children}
    </div>
  );
}
