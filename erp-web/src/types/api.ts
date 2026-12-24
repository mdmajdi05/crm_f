export const PERMISSIONS = [
  "crm.dashboard.view",
  "crm.teams.view",
  "crm.teams.manage",
  "crm.emails.view",
  "crm.emails.label",
  "crm.emails.assign",
  "crm.templates.view",
  "crm.templates.manage",
  "crm.tasks.view",
  "crm.tasks.manage",
  "crm.users.manage",
  "cms.access",
  "cms.manage",
  "cms.mailboxes",
  "users.manage",
  "profile.view",
  "hrms.access",
  "hrms.dashboard.view",
  "hrms.employees.view",
  "hrms.employees.manage",
  "hrms.org.manage",
  "hrms.leave.view",
  "hrms.leave.request",
  "hrms.leave.approve",
  "hrms.leave.manage",
  "hrms.attendance.view",
  "hrms.attendance.manage",
  "hrms.attendance.approve",
  "hrms.timesheets.view",
  "hrms.timesheets.manage",
  "hrms.timesheets.approve",
  "hrms.payroll.view",
  "hrms.payroll.manage",
  "hrms.reports.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type Role = "SUPER_ADMIN" | "ADMIN" | "DEVELOPER" | "TEAM_LEADER" | "MEMBER";

export type ModuleKey = "HRMS" | "CMS" | "CRM";

export interface Me {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  role: Role;
  modules: ModuleKey[];
  permissions: Permission[];
  teamId?: string;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paged<T> {
  items: T[];
  meta: PageMeta;
}

export interface ApiError {
  status?: number;
  code: string;
  message: string;
  details?: unknown;
}

/* ---------------------------------- CRM ---------------------------------- */

export type EmailCategory = "LEAD" | "ENQUIRY" | "UNCLASSIFIED";
export type Department = "SALES" | "PURCHASE";
export type EmailLabel = "VALID" | "SPAM" | "UNREVIEWED";
export type LeadStatus = "NEW" | "CONTACTED" | "QUOTED" | "WON" | "LOST";

export interface Attachment {
  id: string;
  name: string;
  size: number;
  mime: string;
}

export interface EmailReply {
  id: string;
  fromName: string;
  body: string;
  sentAt: string;
}

export interface AssignmentEvent {
  id: string;
  toName: string;
  byName: string;
  at: string;
}

export interface Email {
  id: string;
  subject: string;
  fromName: string;
  fromEmail: string;
  toEmail: string;
  receivedAt: string;
  websiteId: string;
  websiteDomain: string;
  category: EmailCategory;
  department: Department;
  label: EmailLabel;
  teamId?: string;
  assigneeId?: string;
  preview: string;
  bodyHtml: string;
  attachments: Attachment[];
  replies: EmailReply[];
  assignmentHistory: AssignmentEvent[];
  leadStatus: LeadStatus | null;
}

export interface EmailFilters {
  websiteId?: string;
  category?: EmailCategory;
  department?: Department;
  label?: EmailLabel;
  teamId?: string;
  assigneeId?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export type TeamType = "SALES" | "PURCHASE";

export interface Team {
  id: string;
  name: string;
  type: TeamType;
  leaderId: string;
  adminId: string;
  memberIds: string[];
  active: boolean;
  createdAt: string;
}

export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH";

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  assigneeId: string;
  createdById: string;
  teamId: string;
  emailId?: string;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  subject: string;
  body: string;
  department?: Department | null;
  isDefault?: boolean;
}

export interface DashboardStats {
  totalLeads: number;
  totalEnquiries: number;
  totalTeams: number;
  unassignedEmails: number;
  valid: number;
  spam: number;
  openTasks: number;
}

export interface DashboardPoint {
  date: string;
  leads: number;
  enquiries: number;
}

export interface DashboardSlice {
  key: string;
  label: string;
  count: number;
}

export interface DashboardResponse {
  stats: DashboardStats;
  perDay: DashboardPoint[];
  byStatus: DashboardSlice[];
  perWebsite: DashboardSlice[];
}

/** Raw response of `GET /crm/dashboard`; aggregated server-side within the actor's scope. */
export interface CrmDashboardResponse {
  totalLeads: number;
  totalEnquiries: number;
  unassigned: number;
  valid: number;
  spam: number;
  openTasks: number;
  teams: { total: number; sales: number; purchase: number };
  leadsByStatus: Record<LeadStatus, number>;
  byWebsite: Array<{ websiteId: string; domain: string; leads: number; enquiries: number }>;
  daily: Array<{ date: string; leads: number; enquiries: number }>;
}

export interface EmailsPage {
  items: Email[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

/* ---------------------------------- CMS ---------------------------------- */

export type WebsiteStatus = "LIVE" | "DRAFT";

export interface SocialLink {
  id: string;
  platform: string;
  url: string;
}

export interface Address {
  id: string;
  websiteId: string;
  label: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  formatted: string;
}

export interface Mailbox {
  id: string;
  address: string;
  type: Department;
}

export interface Website {
  id: string;
  domain: string;
  title: string;
  metaDescription: string;
  logoUrl?: string;
  logoPublicId?: string;
  status: WebsiteStatus;
  createdAt: string;
  socialLinks: SocialLink[];
  emails: string[];
  phones: string[];
  addresses: string[];
  mailboxes: Mailbox[];
  productCount?: number;
  categoryCount?: number;
  blogCount?: number;
}

export interface Product {
  id: string;
  websiteId: string;
  partNumber: string;
  nsn: string;
  name: string;
  slug: string;
  description: string;
  brandId: string;
  brandName?: string;
  categoryId: string;
  categoryName?: string;
  price: number;
  stock: number;
  imageUrl?: string;
  imagePublicId?: string;
  datasheetUrl?: string;
  datasheetPublicId?: string;
  features: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  websiteId: string;
  name: string;
  slug: string;
  group: string;
  description: string;
  partCount: number;
  imageUrl?: string;
  imagePublicId?: string;
  icon: string;
  features: string[];
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  group: string;
  categoryIds: string[];
  description: string;
  aliases: string[];
  websiteIds: string[];
}

export type BlogStatus = "DRAFT" | "PUBLISHED";

export interface Blog {
  id: string;
  websiteId: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverUrl?: string;
  coverPublicId?: string;
  status: BlogStatus;
  authorId: string;
  publishedAt?: string;
  updatedAt: string;
}

export interface PageSeo {
  id: string;
  websiteId: string;
  path: string;
  title: string;
  metaDescription: string;
  ogImageUrl?: string;
  updatedAt?: string;
}

export type ContactKind = "EMAIL" | "PHONE" | "ADDRESS" | "SOCIAL";

export interface Contact {
  id: string;
  websiteId: string;
  label: string;
  kind: ContactKind;
  value: string;
}

export interface SessionInfo {
  id: string;
  current: boolean;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: Role;
  modules: ModuleKey[];
  status: "ACTIVE" | "INVITED" | "SUSPENDED";
  teamId?: string;
  createdAt: string;
  memberships?: Array<{ module: ModuleKey; role: "ADMIN" | "TEAM_LEADER" | "MEMBER" }>;
}
