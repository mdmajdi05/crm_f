import {
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  Contact,
  FileSpreadsheet,
  FileText,
  Gauge,
  Globe,
  Inbox,
  Layers,
  LayoutDashboard,
  type LucideIcon,
  Mail,
  Settings,
  ShieldCheck,
  Tags,
  UserRound,
  Users,
  UsersRound,
} from "lucide-react";
import type { Me, Permission } from "@/types/api";
import { can, canAny } from "./permissions";

export type WorkspaceKey = "CRM" | "CMS" | "HRMS" | "ADMIN";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  permission?: Permission;
  anyOf?: Permission[];
}

export interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}

export interface ModuleMeta {
  key: WorkspaceKey;
  label: string;
  description: string;
  icon: LucideIcon;
  href: string;
  homeLabel: string;
  defaultPath: string;
}

export const MODULE_META: Record<WorkspaceKey, ModuleMeta> = {
  CRM: {
    key: "CRM",
    label: "CRM",
    description: "Inbound emails, leads, teams, templates and follow-up tasks.",
    icon: Contact,
    href: "/workspace/crm",
    homeLabel: "CRM workspace",
    defaultPath: "/workspace/crm/dashboard",
  },
  CMS: {
    key: "CMS",
    label: "CMS",
    description: "Websites, product catalogues, categories, brands and published content.",
    icon: Globe,
    href: "/workspace/cms",
    homeLabel: "CMS workspace",
    defaultPath: "/workspace/cms",
  },
  HRMS: {
    key: "HRMS",
    label: "HRMS",
    description: "People records, organization, leave, attendance, timesheets and payroll exports.",
    icon: Briefcase,
    href: "/workspace/hrms",
    homeLabel: "HRMS workspace",
    defaultPath: "/workspace/hrms",
  },
  ADMIN: {
    key: "ADMIN",
    label: "Administration",
    description: "User accounts, memberships, roles and access grants.",
    icon: ShieldCheck,
    href: "/workspace/admin/users",
    homeLabel: "Administration",
    defaultPath: "/workspace/admin/users",
  },
};

export const HRMS_NAV: NavItem[] = [
  {
    label: "Overview",
    href: "/workspace/hrms",
    icon: LayoutDashboard,
    permission: "hrms.dashboard.view",
  },
  {
    label: "People",
    href: "/workspace/hrms/employees",
    icon: UsersRound,
    permission: "hrms.employees.view",
  },
  {
    label: "Org structure",
    href: "/workspace/hrms/org",
    icon: Building2,
    permission: "hrms.employees.view",
  },
  {
    label: "Leave",
    href: "/workspace/hrms/leave",
    icon: CalendarDays,
    permission: "hrms.leave.view",
  },
  {
    label: "Attendance",
    href: "/workspace/hrms/attendance",
    icon: Clock,
    permission: "hrms.attendance.view",
  },
  {
    label: "Timesheets",
    href: "/workspace/hrms/timesheets",
    icon: CheckSquare,
    permission: "hrms.timesheets.view",
  },
  {
    label: "Payroll exports",
    href: "/workspace/hrms/payroll",
    icon: FileSpreadsheet,
    permission: "hrms.payroll.view",
  },
  {
    label: "Reports",
    href: "/workspace/hrms/reports",
    icon: BarChart3,
    permission: "hrms.reports.view",
  },
];

export const CRM_NAV: NavItem[] = [
  {
    label: "Dashboard",
    href: "/workspace/crm/dashboard",
    icon: Gauge,
    permission: "crm.dashboard.view",
  },
  { label: "Emails", href: "/workspace/crm/emails", icon: Inbox, permission: "crm.emails.view" },
  { label: "Teams", href: "/workspace/crm/teams", icon: Users, permission: "crm.teams.view" },
  {
    label: "Templates",
    href: "/workspace/crm/templates",
    icon: FileText,
    permission: "crm.templates.view",
  },
  {
    label: "Tasks",
    href: "/workspace/crm/tasks",
    icon: CheckSquare,
    permission: "crm.tasks.view",
  },
];

export const CMS_MAIN_NAV: NavItem[] = [
  { label: "Websites", href: "/workspace/cms", icon: Globe, permission: "cms.access" },
  {
    label: "All products",
    href: "/workspace/cms/products",
    icon: Building2,
    permission: "cms.access",
  },
  {
    label: "All categories",
    href: "/workspace/cms/categories",
    icon: Layers,
    permission: "cms.access",
  },
  { label: "Brands", href: "/workspace/cms/brands", icon: Tags, permission: "cms.access" },
];

export const ADMIN_NAV: NavItem[] = [
  {
    label: "Users",
    href: "/workspace/admin/users",
    icon: ShieldCheck,
    anyOf: ["users.manage", "crm.users.manage"],
  },
];

/** Relative website sections used by the CMS website context bar. */
export const CMS_NAV = [
  { label: "Settings", href: "settings", icon: Settings },
  { label: "Products", href: "products", icon: Building2 },
  { label: "Categories", href: "categories", icon: Tags },
  { label: "Blogs", href: "blogs", icon: BookOpen },
  { label: "Pages", href: "pages", icon: FileText },
  { label: "Contacts", href: "contacts", icon: Mail },
  { label: "Mailboxes", href: "mailboxes", icon: Inbox },
] as const;

function itemAllowed(me: Me, item: NavItem): boolean {
  if (item.permission && !can(me, item.permission)) return false;
  if (item.anyOf && !canAny(me, item.anyOf)) return false;
  return true;
}

export function canAccessModule(me: Me, key: WorkspaceKey): boolean {
  switch (key) {
    case "CRM":
      return (
        can(me, "crm.dashboard.view") ||
        can(me, "crm.emails.view") ||
        can(me, "crm.tasks.view") ||
        can(me, "crm.teams.view") ||
        can(me, "crm.templates.view")
      );
    case "CMS":
      return can(me, "cms.access");
    case "HRMS":
      return can(me, "hrms.access");
    case "ADMIN":
      return can(me, "users.manage") || can(me, "crm.users.manage");
  }
}

export function getAccessibleModules(me: Me): WorkspaceKey[] {
  const order: WorkspaceKey[] = ["HRMS", "CRM", "CMS", "ADMIN"];
  return order.filter((key) => canAccessModule(me, key));
}

export function getModuleForPath(pathname: string | null): WorkspaceKey | null {
  if (!pathname?.startsWith("/workspace/")) return null;
  const segment = pathname.split("/")[2]?.toUpperCase();
  if (segment === "CRM" || segment === "CMS" || segment === "HRMS" || segment === "ADMIN") {
    return segment;
  }
  return null;
}

export function getModuleNav(key: WorkspaceKey): NavItem[] {
  switch (key) {
    case "CRM":
      return CRM_NAV;
    case "CMS":
      return CMS_MAIN_NAV;
    case "HRMS":
      return HRMS_NAV;
    case "ADMIN":
      return ADMIN_NAV;
  }
}

export function getWorkspaceNav(me: Me, key: WorkspaceKey): NavItem[] {
  return getModuleNav(key).filter((item) => itemAllowed(me, item) && canAccessModule(me, key));
}

/** Flat searchable list of every workspace screen available to the signed-in user. */
export function getSearchableDestinations(me: Me): Array<{
  module: WorkspaceKey;
  label: string;
  href: string;
  icon: LucideIcon;
}> {
  const destinations: Array<{
    module: WorkspaceKey;
    label: string;
    href: string;
    icon: LucideIcon;
  }> = [];
  for (const key of getAccessibleModules(me)) {
    for (const item of getModuleNav(key).filter((navItem) => itemAllowed(me, navItem))) {
      destinations.push({ module: key, label: item.label, href: item.href, icon: item.icon });
    }
  }
  if (can(me, "profile.view") || me.id) {
    destinations.push({
      module: "ADMIN",
      label: "Profile and security",
      href: "/profile",
      icon: UserRound,
    });
  }
  return destinations;
}

export const LAUNCHER_LINK: NavItem = {
  label: "All modules",
  href: "/",
  icon: LayoutDashboard,
};
