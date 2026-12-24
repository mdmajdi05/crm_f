import { Briefcase, Contact, Globe } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";

const modules = [
  {
    name: "CRM",
    description: "Lead inbox, templates, teams and follow-up tasks",
    icon: Contact,
  },
  {
    name: "CMS",
    description: "Websites, catalogues, categories and published content",
    icon: Globe,
  },
  {
    name: "HRMS",
    description: "People, organization, leave, attendance and payroll exports",
    icon: Briefcase,
  },
];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-12 text-sidebar-ink lg:flex xl:p-16">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-sidebar-ink font-display text-xl font-semibold leading-none text-sidebar">
            {APP_NAME.slice(0, 1)}
          </span>
          <span>
            <span className="block font-display text-lg leading-tight tracking-tight">
              {APP_NAME}
            </span>
            <span className="mt-0.5 block text-[11px] text-sidebar-muted">{APP_TAGLINE}</span>
          </span>
        </div>

        <div className="max-w-md">
          <h1 className="text-balance font-display text-5xl leading-[1.06] text-sidebar-ink xl:text-[3.4rem]">
            One operating system for enquiries, content and people.
          </h1>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-sidebar-muted">
            Sign in to open the workspaces your team has granted you. Every action is checked
            against your role.
          </p>

          <ul className="mt-10 border-t border-white/10">
            {modules.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.name}
                  className="flex items-start gap-4 border-b border-white/10 py-4"
                >
                  <Icon className="mt-0.5 size-4 shrink-0 text-sidebar-muted" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold tracking-tight text-sidebar-ink">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-sidebar-muted">
                      {item.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex items-center justify-between text-[11px] text-sidebar-muted">
          <span>{APP_NAME} · Internal systems</span>
          <span>Authorized access only</span>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <div className="flex items-center gap-3 px-5 py-5 sm:px-8 lg:hidden">
          <Link href="/login" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-sidebar font-display text-lg font-semibold leading-none text-sidebar-ink">
              {APP_NAME.slice(0, 1)}
            </span>
            <span>
              <span className="block font-display text-base font-semibold leading-tight text-ink">
                {APP_NAME}
              </span>
              <span className="block text-[10px] text-muted">{APP_TAGLINE}</span>
            </span>
          </Link>
        </div>

        <main
          id="main"
          className="flex flex-1 items-center justify-center px-5 pb-10 pt-2 sm:px-8 lg:px-12 lg:py-12"
        >
          <div className="w-full max-w-[25rem] animate-slide-up">{children}</div>
        </main>

        <p className="px-5 pb-5 text-center text-[11px] text-muted sm:px-8 lg:px-12 lg:text-left">
          Access is limited to the modules granted to your work account.
        </p>
      </div>
    </div>
  );
}
