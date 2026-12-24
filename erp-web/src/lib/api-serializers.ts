import type {
  AssignmentEvent,
  Attachment,
  Blog,
  Brand,
  Category,
  Contact,
  Email,
  EmailReply,
  Mailbox,
  Me,
  ModuleKey,
  PageSeo,
  Permission,
  Product,
  Role,
  Task,
  Team,
  Template,
  User,
  Website,
} from "@/types/api";
import { PERMISSIONS } from "@/types/api";

interface ApiUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  avatarUrl?: string | null;
  isSuperAdmin: boolean;
  isDeveloper: boolean;
  memberships: Array<{ module: ModuleKey; role: "ADMIN" | "TEAM_LEADER" | "MEMBER" }>;
  /** Authoritative permission list computed by the API (`serializeMe`). */
  permissions?: Permission[];
  teamId?: string | null;
}

const CRM_ADMIN: Permission[] = [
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
  "users.manage",
  "profile.view",
];
const CRM_LEADER: Permission[] = [
  "crm.dashboard.view",
  "crm.teams.view",
  "crm.emails.view",
  "crm.emails.label",
  "crm.emails.assign",
  "crm.templates.view",
  "crm.tasks.view",
  "crm.tasks.manage",
  "profile.view",
];
const CRM_MEMBER: Permission[] = [
  "crm.emails.view",
  "crm.templates.view",
  "crm.tasks.view",
  "profile.view",
];
const CMS_ADMIN: Permission[] = ["cms.access", "cms.manage", "cms.mailboxes", "profile.view"];
const HRMS_ADMIN: Permission[] = [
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
  "profile.view",
];
const HRMS_LEADER: Permission[] = [
  "hrms.access",
  "hrms.dashboard.view",
  "hrms.employees.view",
  "hrms.leave.view",
  "hrms.leave.request",
  "hrms.leave.approve",
  "hrms.attendance.view",
  "hrms.attendance.manage",
  "hrms.attendance.approve",
  "hrms.timesheets.view",
  "hrms.timesheets.manage",
  "hrms.timesheets.approve",
  "hrms.reports.view",
  "profile.view",
];
const HRMS_MEMBER: Permission[] = [
  "hrms.access",
  "hrms.dashboard.view",
  "hrms.employees.view",
  "hrms.leave.view",
  "hrms.leave.request",
  "hrms.attendance.view",
  "hrms.timesheets.view",
  "hrms.timesheets.manage",
  "profile.view",
];

export function toMe(user: ApiUser): Me {
  const modules = user.memberships.map((membership) => membership.module);
  let role: Role = "MEMBER";
  let permissions: Permission[] = [];

  if (user.isSuperAdmin) {
    role = "SUPER_ADMIN";
  } else {
    const crm = user.memberships.find((membership) => membership.module === "CRM");
    const cms = user.memberships.find((membership) => membership.module === "CMS");
    const hrms = user.memberships.find((membership) => membership.module === "HRMS");
    if (user.isDeveloper) role = "DEVELOPER";
    else if (crm?.role === "ADMIN" || cms?.role === "ADMIN" || hrms?.role === "ADMIN") {
      role = "ADMIN";
    } else if (crm?.role === "TEAM_LEADER" || hrms?.role === "TEAM_LEADER") {
      role = "TEAM_LEADER";
    } else role = "MEMBER";
  }

  if (Array.isArray(user.permissions)) {
    // The API is the single source of truth for grants; never recompute them here.
    permissions = [...new Set(user.permissions)];
  } else if (user.isSuperAdmin) {
    permissions = [...PERMISSIONS];
  } else {
    const crm = user.memberships.find((membership) => membership.module === "CRM");
    const cms = user.memberships.find((membership) => membership.module === "CMS");
    if (crm?.role === "ADMIN") permissions.push(...CRM_ADMIN);
    if (crm?.role === "TEAM_LEADER") permissions.push(...CRM_LEADER);
    if (crm?.role === "MEMBER") permissions.push(...CRM_MEMBER);
    if (cms?.role === "ADMIN") permissions.push(...CMS_ADMIN);
    const hrms = user.memberships.find((membership) => membership.module === "HRMS");
    if (hrms?.role === "ADMIN") permissions.push(...HRMS_ADMIN);
    if (hrms?.role === "TEAM_LEADER") permissions.push(...HRMS_LEADER);
    if (hrms?.role === "MEMBER") permissions.push(...HRMS_MEMBER);
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? undefined,
    avatarUrl: user.avatarUrl ?? undefined,
    role,
    modules,
    permissions: [...new Set(permissions)],
    teamId: user.teamId ?? undefined,
  };
}

interface RawTeam {
  id: string;
  name: string;
  department: "SALES" | "PURCHASE";
  leaderId: string;
  adminId: string;
  isActive: boolean;
  createdAt: string | Date;
  memberIds?: string[];
  members?: Array<{ userId: string }>;
}

export function toTeam(team: RawTeam): Team {
  return {
    id: team.id,
    name: team.name,
    type: team.department,
    leaderId: team.leaderId,
    adminId: team.adminId,
    memberIds: team.memberIds ?? team.members?.map((member) => member.userId) ?? [],
    active: team.isActive,
    createdAt: new Date(team.createdAt).toISOString(),
  };
}

interface RawUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role?: Role;
  isSuperAdmin?: boolean;
  isDeveloper?: boolean;
  status: "ACTIVE" | "PENDING" | "DISABLED";
  createdAt: string | Date;
  memberships?: Array<{ module: ModuleKey; role: "ADMIN" | "TEAM_LEADER" | "MEMBER" }>;
  teams?: Array<{ teamId: string }>;
  teamIds?: string[];
  ledTeams?: Array<{ id: string }>;
}

export function toUser(user: RawUser): User {
  const memberships = user.memberships ?? [];
  const role =
    user.role ??
    (user.isSuperAdmin
      ? "SUPER_ADMIN"
      : user.isDeveloper
        ? "DEVELOPER"
        : memberships.some((membership) => membership.role === "ADMIN")
          ? "ADMIN"
          : (memberships.find((membership) => membership.module === "CRM")?.role ?? "MEMBER"));
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? undefined,
    role,
    modules: memberships.map((membership) => membership.module),
    status:
      user.status === "PENDING" ? "INVITED" : user.status === "DISABLED" ? "SUSPENDED" : "ACTIVE",
    teamId: user.teams?.[0]?.teamId ?? user.teamIds?.[0] ?? user.ledTeams?.[0]?.id,
    createdAt: new Date(user.createdAt).toISOString(),
    memberships,
  };
}

interface RawEmail {
  id: string;
  subject: string;
  fromName?: string | null;
  fromEmail?: string;
  fromAddress?: string | null;
  toEmail?: string;
  toAddress?: string | null;
  receivedAt: string | Date;
  websiteId: string;
  websiteDomain?: string;
  website?: { domain: string };
  category: Email["category"];
  department: Email["department"];
  label: Email["label"];
  teamId?: string | null;
  assigneeId?: string | null;
  textBody?: string | null;
  htmlBody?: string | null;
  preview?: string | null;
  bodyHtml?: string | null;
  leadStatus?: Email["leadStatus"] | null;
  attachments?: Array<{
    id: string;
    size: number;
    name?: string;
    mime?: string;
    fileName?: string;
    mimeType?: string;
  }>;
  replies?: Array<{
    id: string;
    body: string;
    sentAt?: string | Date;
    fromName?: string | null;
    createdAt?: string | Date;
    sentBy?: { name: string } | null;
  }>;
  assignmentHistory?: Array<{
    id: string;
    toName?: string | null;
    byName?: string | null;
    at?: string | Date;
    createdAt?: string | Date;
  }>;
  assignments?: Array<{
    id: string;
    assigneeId?: string | null;
    assignedById?: string;
    toName?: string | null;
    byName?: string | null;
    createdAt?: string | Date;
    at?: string | Date;
  }>;
}

export function toEmail(email: RawEmail): Email {
  const attachments: Attachment[] = (email.attachments ?? []).map((attachment) => ({
    id: attachment.id,
    name: attachment.name ?? attachment.fileName ?? "Attachment",
    size: attachment.size,
    mime: attachment.mime ?? attachment.mimeType ?? "application/octet-stream",
  }));
  const replies: EmailReply[] = (email.replies ?? []).map((reply) => ({
    id: reply.id,
    fromName: reply.fromName ?? reply.sentBy?.name ?? "Team member",
    body: reply.body,
    sentAt: new Date(reply.sentAt ?? reply.createdAt ?? Date.now()).toISOString(),
  }));
  const historySource =
    email.assignmentHistory ??
    (email.assignments ?? []).map((assignment) => ({
      id: assignment.id,
      toName: assignment.toName ?? assignment.assigneeId ?? "Team",
      byName: assignment.byName ?? assignment.assignedById ?? "",
      at: assignment.createdAt ?? assignment.at,
    }));
  const assignmentHistory: AssignmentEvent[] = historySource.map((event) => ({
    id: event.id,
    toName: event.toName ?? "Team",
    byName: event.byName ?? "",
    at: new Date(event.at ?? Date.now()).toISOString(),
  }));
  return {
    id: email.id,
    subject: email.subject,
    fromName: email.fromName ?? email.fromEmail ?? email.fromAddress ?? "",
    fromEmail: email.fromEmail ?? email.fromAddress ?? "",
    toEmail: email.toEmail ?? email.toAddress ?? "",
    receivedAt: new Date(email.receivedAt).toISOString(),
    websiteId: email.websiteId,
    websiteDomain: email.websiteDomain ?? email.website?.domain ?? "",
    category: email.category,
    department: email.department,
    label: email.label,
    teamId: email.teamId ?? undefined,
    assigneeId: email.assigneeId ?? undefined,
    preview: email.preview ?? email.textBody ?? "",
    bodyHtml: email.bodyHtml ?? email.htmlBody ?? "",
    attachments,
    replies,
    assignmentHistory,
    leadStatus: email.leadStatus ?? null,
  };
}

interface RawTask {
  id: string;
  title: string;
  description?: string | null;
  status: Task["status"];
  priority: Task["priority"];
  dueAt?: string | Date | null;
  assigneeId: string;
  createdById: string;
  teamId?: string | null;
  emailId?: string | null;
}

export function toTask(task: RawTask): Task {
  return {
    id: task.id,
    title: task.title,
    description: task.description ?? "",
    status: task.status,
    priority: task.priority,
    dueDate: task.dueAt ? new Date(task.dueAt).toISOString() : "",
    assigneeId: task.assigneeId,
    createdById: task.createdById,
    teamId: task.teamId ?? "",
    emailId: task.emailId ?? undefined,
  };
}

interface RawTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  department?: string | null;
  isDefault?: boolean;
}

export function toTemplate(template: RawTemplate): Template {
  return {
    ...template,
    department: (template.department ?? null) as Template["department"],
    isDefault: template.isDefault ?? false,
    description:
      template.department === "SALES"
        ? "Sales team"
        : template.department === "PURCHASE"
          ? "Purchase team"
          : "All departments",
  };
}

interface RawAddress {
  id?: string;
  line1?: string;
  line2?: string | null;
  city?: string;
  state?: string | null;
  postalCode?: string | null;
  country?: string;
  formatted?: string;
}

interface RawWebsite {
  id: string;
  domain: string;
  title: string;
  metaDescription?: string | null;
  logoUrl?: string | null;
  logoPublicId?: string | null;
  isActive?: boolean;
  status?: "LIVE" | "DRAFT";
  createdAt: string | Date;
  mailboxes?: Array<{
    id: string;
    address: string;
    department?: "SALES" | "PURCHASE";
    type?: "SALES" | "PURCHASE";
  }>;
  contacts?: Array<{ id: string; type: "EMAIL" | "PHONE"; label?: string | null; value: string }>;
  socials?: Array<{ id: string; platform: string; url: string }>;
  addresses?: Array<RawAddress | string>;
  _count?: { products: number; categories?: number; blogs: number };
}

function addressToString(address: RawAddress | string): string {
  if (typeof address === "string") return address;
  if (address.formatted) return address.formatted;
  return [
    address.line1,
    address.line2,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ]
    .filter(Boolean)
    .join(", ");
}

export function toWebsite(website: RawWebsite): Website {
  const contacts = website.contacts ?? [];
  return {
    id: website.id,
    domain: website.domain,
    title: website.title,
    metaDescription: website.metaDescription ?? "",
    logoUrl: website.logoUrl || undefined,
    logoPublicId: website.logoPublicId || undefined,
    status: website.status ?? (website.isActive === false ? "DRAFT" : "LIVE"),
    createdAt: new Date(website.createdAt).toISOString(),
    socialLinks: (website.socials ?? []).map((social) => ({
      id: social.id,
      platform: social.platform,
      url: social.url,
    })),
    emails: contacts.filter((contact) => contact.type === "EMAIL").map((contact) => contact.value),
    phones: contacts.filter((contact) => contact.type === "PHONE").map((contact) => contact.value),
    addresses: (website.addresses ?? []).map(addressToString).filter(Boolean),
    mailboxes: (website.mailboxes ?? []).map((mailbox) => ({
      id: mailbox.id,
      address: mailbox.address,
      type: mailbox.department ?? mailbox.type ?? "SALES",
    })),
    productCount: website._count?.products ?? 0,
    categoryCount: website._count?.categories ?? 0,
    blogCount: website._count?.blogs ?? 0,
  };
}

interface RawProduct {
  id: string;
  websiteId: string;
  partNumber: string;
  nsn?: string | null;
  name?: string | null;
  displayTitle?: string | null;
  description: string;
  slug: string;
  brandId?: string | null;
  brand?: string | null;
  categoryId?: string | null;
  category?: string | null;
  price?: number | string | null;
  unitPrice?: number | string | null;
  stock?: number;
  quantityAvailable?: number;
  imageUrl?: string | null;
  imagePublicId?: string | null;
  datasheetUrl?: string | null;
  datasheetPublicId?: string | null;
  tags?: string[];
  features?: string[];
  createdAt: string | Date;
  updatedAt?: string | Date;
}

export function toProduct(product: RawProduct): Product {
  const rawPrice = product.price ?? product.unitPrice;
  return {
    id: product.id,
    websiteId: product.websiteId,
    partNumber: product.partNumber,
    nsn: product.nsn ?? "",
    name: product.name ?? product.displayTitle ?? product.description,
    slug: product.slug,
    description: product.description,
    brandId: product.brandId ?? "",
    brandName: product.brand ?? undefined,
    categoryId: product.categoryId ?? "",
    categoryName: product.category ?? undefined,
    price: rawPrice == null ? 0 : Number(rawPrice),
    stock: product.stock ?? product.quantityAvailable ?? 0,
    imageUrl: product.imageUrl || undefined,
    imagePublicId: product.imagePublicId || undefined,
    datasheetUrl: product.datasheetUrl || undefined,
    datasheetPublicId: product.datasheetPublicId || undefined,
    features: product.features ?? product.tags ?? [],
    createdAt: new Date(product.createdAt).toISOString(),
    updatedAt: product.updatedAt ? new Date(product.updatedAt).toISOString() : undefined,
  };
}

interface RawCategory {
  id: string;
  websiteId: string;
  name: string;
  slug: string;
  group?: string | null;
  description?: string | null;
  partCount: number;
  image?: string | null;
  imageUrl?: string | null;
  imagePublicId?: string | null;
  icon?: string | null;
  features: string[];
}

export function toCategory(category: RawCategory): Category {
  return {
    id: category.id,
    websiteId: category.websiteId,
    name: category.name,
    slug: category.slug,
    group: category.group ?? "",
    description: category.description ?? "",
    partCount: category.partCount,
    imageUrl: category.imageUrl || category.image || undefined,
    imagePublicId: category.imagePublicId || undefined,
    icon: category.icon ?? "",
    features: category.features,
  };
}

interface RawBrand {
  id: string;
  name: string;
  slug: string;
  group?: string | null;
  description?: string | null;
  aliases: string[];
  categories: string[];
  websites?: Array<{ websiteId: string }>;
}

export function toBrand(brand: RawBrand): Brand {
  return {
    id: brand.id,
    name: brand.name,
    slug: brand.slug,
    group: brand.group ?? "",
    categoryIds: brand.categories,
    description: brand.description ?? "",
    aliases: brand.aliases,
    websiteIds: brand.websites?.map((website) => website.websiteId) ?? [],
  };
}

interface RawBlog {
  id: string;
  websiteId: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  content: string;
  coverUrl?: string | null;
  coverPublicId?: string | null;
  status: Blog["status"];
  publishedAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export function toBlog(blog: RawBlog): Blog {
  return {
    id: blog.id,
    websiteId: blog.websiteId,
    title: blog.title,
    slug: blog.slug,
    excerpt: blog.excerpt ?? "",
    content: blog.content,
    coverUrl: blog.coverUrl || undefined,
    coverPublicId: blog.coverPublicId || undefined,
    status: blog.status,
    authorId: "",
    publishedAt: blog.publishedAt ? new Date(blog.publishedAt).toISOString() : undefined,
    updatedAt: new Date(blog.updatedAt ?? Date.now()).toISOString(),
  };
}

interface RawPage {
  id: string;
  websiteId: string;
  path: string;
  title: string;
  description?: string | null;
  metaDescription?: string | null;
  ogImage?: string | null;
  ogImageUrl?: string | null;
  updatedAt?: string | Date | null;
}

export function toPage(page: RawPage): PageSeo {
  return {
    id: page.id,
    websiteId: page.websiteId,
    path: page.path,
    title: page.title,
    metaDescription: page.metaDescription ?? page.description ?? "",
    ogImageUrl: page.ogImageUrl || page.ogImage || undefined,
    updatedAt: page.updatedAt ? new Date(page.updatedAt).toISOString() : undefined,
  };
}

interface RawContact {
  id: string;
  websiteId: string;
  kind?: Contact["kind"];
  type?: "EMAIL" | "PHONE";
  label?: string | null;
  value?: string;
  platform?: string;
  url?: string;
  line1?: string;
  line2?: string | null;
  city?: string;
  state?: string | null;
  postalCode?: string | null;
  country?: string;
}

export function toContact(contact: RawContact): Contact {
  const kind = contact.kind ?? contact.type ?? (contact.platform ? "SOCIAL" : "ADDRESS");
  return {
    id: contact.id,
    websiteId: contact.websiteId,
    label: contact.label ?? contact.platform ?? "Address",
    kind,
    value:
      contact.value ??
      contact.url ??
      [
        contact.line1,
        contact.line2,
        contact.city,
        contact.state,
        contact.postalCode,
        contact.country,
      ]
        .filter(Boolean)
        .join(", "),
  };
}

export function toMailbox(mailbox: {
  id: string;
  address: string;
  department: "SALES" | "PURCHASE";
}): Mailbox {
  return { id: mailbox.id, address: mailbox.address, type: mailbox.department };
}
