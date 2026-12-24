import type { Prisma } from "@/generated/prisma/client";
import type { Department, EmailCategory, EmailLabel, LeadStatus } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { attachmentDownloadUrl } from "@/lib/cloudinary";
import { parseDateOnly } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { sendEmail as deliverEmail } from "@/lib/mailer";
import { rateLimitSend } from "@/lib/rateLimit";
import {
  canAssignEmail,
  canLabelEmail,
  emailScope,
  isCrmAdmin,
  isCrmMember,
  isCrmTeamLeader,
} from "@/lib/rbac";
import { classifyEmail, isEmailAddress, sanitizeEmailHtml } from "@/lib/sanitize";
import { requireCrm, requireCrmStaff } from "./policy";
import {
  emailDetailInclude,
  emailListSelect,
  serializeEmailDetail,
  serializeEmailListItem,
} from "./serializer";

export interface EmailListFilters {
  websiteId?: string;
  category?: EmailCategory;
  department?: Department;
  label?: EmailLabel;
  leadStatus?: LeadStatus;
  teamId?: string;
  assigneeId?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
  sort?: string;
  order?: "asc" | "desc";
}

const SORTABLE: Record<string, keyof Prisma.EmailOrderByWithRelationInput> = {
  receivedAt: "receivedAt",
  subject: "subject",
  fromAddress: "fromAddress",
  category: "category",
  label: "label",
  department: "department",
  leadStatus: "leadStatus",
};

export async function listEmails(actor: SessionUser, filters: EmailListFilters) {
  requireCrm(actor);

  const conditions: Prisma.EmailWhereInput[] = [emailScope(actor)];
  if (filters.websiteId) conditions.push({ websiteId: filters.websiteId });
  if (filters.category) conditions.push({ category: filters.category });
  if (filters.department) conditions.push({ department: filters.department });
  if (filters.label) conditions.push({ label: filters.label });
  if (filters.leadStatus) conditions.push({ leadStatus: filters.leadStatus });
  if (filters.teamId) conditions.push({ teamId: filters.teamId });
  if (filters.assigneeId) conditions.push({ assigneeId: filters.assigneeId });

  const from = parseDateOnly(filters.from);
  const to = parseDateOnly(filters.to, true);
  if (from || to) {
    conditions.push({
      receivedAt: {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      },
    });
  }

  if (filters.q) {
    conditions.push({
      OR: [
        { subject: { contains: filters.q, mode: "insensitive" } },
        { fromAddress: { contains: filters.q, mode: "insensitive" } },
        { fromName: { contains: filters.q, mode: "insensitive" } },
        { textBody: { contains: filters.q, mode: "insensitive" } },
      ],
    });
  }

  const page = filters.page && filters.page > 0 ? filters.page : 1;
  const limit = filters.limit ? Math.min(Math.max(filters.limit, 1), 100) : 20;
  const field = filters.sort ? SORTABLE[filters.sort] : undefined;
  const orderBy: Prisma.EmailOrderByWithRelationInput = field
    ? ({ [field]: filters.order ?? "desc" } as Prisma.EmailOrderByWithRelationInput)
    : { receivedAt: "desc" };

  const [total, emails] = await Promise.all([
    prisma.email.count({ where: { AND: conditions } }),
    prisma.email.findMany({
      where: { AND: conditions },
      select: emailListSelect,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: emails.map(serializeEmailListItem), meta: { page, limit, total } };
}

/** Scoped lookup; a record outside the scope is reported as 404, never 403. */
async function findEmailForActor(actor: SessionUser, id: string) {
  const email = await prisma.email.findFirst({
    where: { AND: [{ id }, emailScope(actor)] },
    include: emailDetailInclude,
  });
  if (!email) throw new ApiError(404, "NOT_FOUND");
  return email;
}

export async function getEmail(actor: SessionUser, id: string) {
  requireCrm(actor);
  const email = await findEmailForActor(actor, id);

  const userIds = new Set<string>();
  for (const assignment of email.assignments) {
    userIds.add(assignment.assignedById);
    if (assignment.assigneeId) userIds.add(assignment.assigneeId);
  }

  const users = userIds.size
    ? await prisma.user.findMany({
        where: { id: { in: [...userIds] } },
        select: { id: true, name: true },
      })
    : [];

  return serializeEmailDetail(email, new Map(users.map((user) => [user.id, user.name])));
}

export interface CreateManualEmailInput {
  websiteId: string;
  fromName: string;
  fromAddress: string;
  subject: string;
  textBody: string;
  department: Department;
}

/** A lead captured by phone or in person, typed into the CRM by staff. */
export async function createManualEmail(actor: SessionUser, input: CreateManualEmailInput) {
  requireCrmStaff(actor);

  const website = await prisma.website.findFirst({
    where: { id: input.websiteId, isActive: true },
    select: { id: true, domain: true, mailboxes: { select: { address: true, department: true } } },
  });
  if (!website) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "websiteId", message: "Choose an active website" },
    ]);
  }

  const mailbox =
    website.mailboxes.find((item) => item.department === input.department) ?? website.mailboxes[0];
  if (!mailbox) {
    throw new ApiError(
      409,
      "NO_MAILBOX",
      [{ field: "websiteId", message: "Add a verified mailbox for this website first" }],
      "Add a verified mailbox for this website before capturing a lead.",
    );
  }
  const toAddress = mailbox.address;

  const email = await prisma.email.create({
    data: {
      websiteId: website.id,
      source: "MANUAL",
      fromAddress: input.fromAddress,
      fromName: input.fromName.trim(),
      toAddress,
      subject: input.subject.trim(),
      textBody: input.textBody,
      category: "LEAD",
      department: input.department,
      label: "UNREVIEWED",
      leadStatus: "NEW",
    },
  });

  await audit({
    actorId: actor.id,
    action: "email.create_manual",
    entity: "Email",
    entityId: email.id,
    meta: { websiteId: website.id, department: email.department },
  });

  return getEmail(actor, email.id);
}

export interface CreateManualLeadInput {
  websiteId: string;
  contactName: string;
  company: string;
  email?: string;
  phone?: string;
  notes?: string;
  department: Department;
}

/** A phone/email lead captured from the CRM dialog; stored as a manual LEAD email. */
export async function createManualLead(actor: SessionUser, input: CreateManualLeadInput) {
  requireCrmStaff(actor);

  const fromAddress = input.email?.trim() || input.phone?.trim();
  if (!fromAddress) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "email", message: "Provide an email address or phone number" },
    ]);
  }

  const lines = [
    `Company: ${input.company.trim()}`,
    input.phone?.trim() ? `Phone: ${input.phone.trim()}` : "",
    input.notes?.trim() ?? "",
  ].filter(Boolean);

  return createManualEmail(actor, {
    websiteId: input.websiteId,
    fromName: input.contactName.trim(),
    fromAddress,
    subject: `Lead: ${input.company.trim()}`,
    textBody: lines.join("\n"),
    department: input.department,
  });
}

export interface UpdateEmailInput {
  category?: EmailCategory;
  department?: Department;
  leadStatus?: LeadStatus | null;
}

export async function updateEmail(actor: SessionUser, id: string, input: UpdateEmailInput) {
  requireCrm(actor);
  const email = await findEmailForActor(actor, id);

  // `validate()` returns matched params alongside body fields, so read the
  // editable fields explicitly instead of inspecting the whole input object.
  const { category: nextCategory, department: nextDepartment, leadStatus: nextLeadStatus } = input;

  const memberOnly = isCrmMember(actor) && !isCrmAdmin(actor) && !isCrmTeamLeader(actor);
  if (memberOnly && (nextCategory !== undefined || nextDepartment !== undefined)) {
    throw new ApiError(403, "FORBIDDEN", [{ message: "Members can only change the lead status" }]);
  }

  if (nextDepartment !== undefined && email.team && email.team.department !== nextDepartment) {
    throw new ApiError(
      409,
      "DEPARTMENT_MISMATCH",
      [{ message: "Move the email to a team in the new department first" }],
      "Move the email to a team in the new department first.",
    );
  }

  const category = nextCategory ?? email.category;
  let leadStatus = nextLeadStatus !== undefined ? nextLeadStatus : email.leadStatus;
  if (category !== "LEAD") leadStatus = null;
  else if (category === "LEAD" && !leadStatus) leadStatus = email.leadStatus ?? "NEW";

  const changedFields = [
    ...(nextCategory !== undefined ? ["category"] : []),
    ...(nextDepartment !== undefined ? ["department"] : []),
    ...(nextLeadStatus !== undefined ? ["leadStatus"] : []),
  ];

  const updated = await prisma.email.update({
    where: { id },
    data: {
      ...(nextCategory !== undefined ? { category: nextCategory } : {}),
      ...(nextDepartment !== undefined ? { department: nextDepartment } : {}),
      leadStatus,
    },
    select: emailListSelect,
  });

  await audit({
    actorId: actor.id,
    action: memberOnly ? "email.lead_status" : "email.update",
    entity: "Email",
    entityId: id,
    meta: { fields: changedFields },
  });

  return serializeEmailListItem(updated);
}

export async function bulkLabel(actor: SessionUser, ids: string[], label: EmailLabel) {
  requireCrmStaff(actor);

  const emails = await prisma.email.findMany({
    where: { AND: [{ id: { in: ids } }, emailScope(actor)] },
    select: {
      id: true,
      teamId: true,
      assigneeId: true,
      team: { select: { leaderId: true } },
    },
  });

  if (emails.length !== ids.length) throw new ApiError(404, "NOT_FOUND");

  for (const email of emails) {
    if (!canLabelEmail(actor, email)) throw new ApiError(404, "NOT_FOUND");
  }

  await prisma.$transaction([
    prisma.email.updateMany({ where: { id: { in: ids } }, data: { label } }),
  ]);

  await audit({
    actorId: actor.id,
    action: "email.bulk_label",
    entity: "Email",
    entityId: null,
    meta: { ids, label },
  });

  return { updated: ids.length, label };
}

export interface BulkAssignInput {
  ids: string[];
  teamId?: string | null;
  assigneeId?: string | null;
}

export async function bulkAssign(actor: SessionUser, input: BulkAssignInput) {
  requireCrmStaff(actor);

  const emails = await prisma.email.findMany({
    where: { AND: [{ id: { in: input.ids } }, emailScope(actor)] },
    select: {
      id: true,
      teamId: true,
      assigneeId: true,
      department: true,
      team: { select: { id: true, leaderId: true, department: true } },
    },
  });

  if (emails.length !== input.ids.length) throw new ApiError(404, "NOT_FOUND");

  for (const email of emails) {
    if (!canAssignEmail(actor, email)) throw new ApiError(404, "NOT_FOUND");
  }

  if (input.teamId !== undefined && input.teamId !== null && !isCrmAdmin(actor)) {
    throw new ApiError(403, "FORBIDDEN", [
      { field: "teamId", message: "Only a CRM admin can move emails between teams" },
    ]);
  }

  let targetTeam: { id: string; leaderId: string; department: Department } | null = null;
  if (input.teamId) {
    targetTeam = await prisma.team.findFirst({
      where: {
        id: input.teamId,
        isActive: true,
        ...(actor.isSuperAdmin || isCrmAdmin(actor) ? {} : { leaderId: actor.id }),
      },
      select: { id: true, leaderId: true, department: true },
    });
    if (!targetTeam) throw new ApiError(404, "NOT_FOUND");
  }

  let assignee: { id: string } | null = null;
  if (input.assigneeId) {
    const user = await prisma.user.findFirst({
      where: {
        id: input.assigneeId,
        status: "ACTIVE",
        memberships: { some: { module: "CRM" } },
      },
      select: { id: true },
    });
    if (!user) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "assigneeId", message: "Choose an active CRM user" },
      ]);
    }
    assignee = user;
  }

  const changes: {
    id: string;
    teamId: string;
    assigneeId: string | null;
  }[] = [];

  for (const email of emails) {
    const teamId = targetTeam?.id ?? email.teamId;
    if (!teamId) {
      throw new ApiError(
        409,
        "TEAM_REQUIRED",
        [{ message: "Choose a team before assigning this email" }],
        "Choose a team before assigning this email.",
      );
    }

    const department = targetTeam?.department ?? email.team?.department;
    if (department && department !== email.department) {
      throw new ApiError(
        409,
        "DEPARTMENT_MISMATCH",
        [{ message: "The team's department must match the email's department" }],
        "The team's department must match the email's department.",
      );
    }

    if (email.team && !targetTeam && email.team.department !== email.department) {
      throw new ApiError(
        409,
        "DEPARTMENT_MISMATCH",
        [{ message: "The team's department must match the email's department" }],
        "The team's department must match the email's department.",
      );
    }

    const movedTeam = Boolean(targetTeam && targetTeam.id !== email.teamId);
    const nextAssignee =
      input.assigneeId !== undefined ? (assignee?.id ?? null) : movedTeam ? null : email.assigneeId;

    if (nextAssignee) {
      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId, userId: nextAssignee } },
        select: { teamId: true },
      });
      if (!membership) {
        throw new ApiError(422, "VALIDATION_ERROR", [
          { field: "assigneeId", message: "The assignee must belong to the email's team" },
        ]);
      }
    }

    changes.push({ id: email.id, teamId, assigneeId: nextAssignee });
  }

  await prisma.$transaction(async (tx) => {
    for (const change of changes) {
      await tx.email.update({
        where: { id: change.id },
        data: { teamId: change.teamId, assigneeId: change.assigneeId },
      });
      await tx.assignment.create({
        data: {
          emailId: change.id,
          teamId: change.teamId,
          assigneeId: change.assigneeId,
          assignedById: actor.id,
        },
      });
    }
  });

  await audit({
    actorId: actor.id,
    action: "email.bulk_assign",
    entity: "Email",
    entityId: null,
    meta: { ids: input.ids, teamId: input.teamId ?? null },
  });

  return { updated: changes.length };
}

export async function getAttachmentDownload(actor: SessionUser, id: string, attachmentId: string) {
  requireCrm(actor);
  const email = await findEmailForActor(actor, id);

  const attachment = email.attachments.find((item) => item.id === attachmentId);
  if (!attachment) throw new ApiError(404, "NOT_FOUND");

  await audit({
    actorId: actor.id,
    action: "email.attachment_download",
    entity: "EmailAttachment",
    entityId: attachment.id,
    meta: { emailId: id },
  });

  return {
    url: attachmentDownloadUrl(attachment.publicId, 300),
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    size: attachment.size,
    expiresInSeconds: 300,
  };
}

export interface SendEmailInput {
  websiteId?: string | null;
  to: string;
  templateId?: string | null;
  subject: string;
  body: string;
  parentEmailId?: string | null;
}

/**
 * Sends a reply through Resend. The sender is the website's verified mailbox,
 * so the CRM never sends from a domain it does not own.
 */
export async function sendEmail(actor: SessionUser, input: SendEmailInput) {
  requireCrm(actor);
  await rateLimitSend(actor.id);

  let template: { id: string; department: Department | null } | null = null;
  if (input.templateId) {
    template = await prisma.emailTemplate.findUnique({ where: { id: input.templateId } });
    if (!template) throw new ApiError(404, "NOT_FOUND");
  }

  let parent: { id: string; websiteId: string; department: Department } | null = null;
  if (input.parentEmailId) {
    const email = await prisma.email.findFirst({
      where: { AND: [{ id: input.parentEmailId }, emailScope(actor)] },
      select: { id: true, websiteId: true, department: true },
    });
    if (!email) throw new ApiError(404, "NOT_FOUND");
    parent = email;
  }

  let websiteId = parent?.websiteId;
  if (!websiteId && input.websiteId) {
    const website = await prisma.website.findFirst({
      where: { id: input.websiteId, isActive: true },
      select: { id: true },
    });
    if (!website) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "websiteId", message: "Choose an active website" },
      ]);
    }
    websiteId = website.id;
  }
  if (!websiteId) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "websiteId", message: "Choose a website to send from" },
    ]);
  }

  const department = parent?.department ?? template?.department ?? undefined;
  const mailbox = await prisma.mailbox.findFirst({
    where: {
      websiteId,
      ...(department ? { department } : {}),
      website: { isActive: true },
    },
    orderBy: { address: "asc" },
    select: { address: true },
  });

  const from = mailbox?.address;
  if (!from) {
    throw new ApiError(409, "NO_MAILBOX", [
      { message: "Add a verified mailbox for this website before sending" },
    ]);
  }

  const subject = input.subject.trim();
  const body = input.body;

  // Persist first so a provider outage or crash never loses the record of an
  // attempted send; remove the row again if Resend rejects the message.
  const outbound = await prisma.outboundEmail.create({
    data: {
      parentEmailId: parent?.id ?? null,
      sentById: actor.id,
      toAddress: input.to,
      subject,
      body,
    },
  });

  try {
    const resendId = await deliverEmail({ to: input.to, subject, text: body, from });
    if (resendId) {
      await prisma.outboundEmail.update({ where: { id: outbound.id }, data: { resendId } });
    }
  } catch (error) {
    console.error("[crm] send failed", error);
    await prisma.outboundEmail.delete({ where: { id: outbound.id } }).catch(() => undefined);
    throw error instanceof ApiError ? error : new ApiError(502, "EMAIL_SEND_FAILED");
  }

  await audit({
    actorId: actor.id,
    action: "email.send",
    entity: "OutboundEmail",
    entityId: outbound.id,
    meta: { parentEmailId: parent?.id ?? null },
  });

  return { id: outbound.id, to: outbound.toAddress, subject: outbound.subject };
}

/** Replies to an email in scope through the same mailbox/rate-limited send path. */
export async function replyToEmail(actor: SessionUser, id: string, body: string) {
  requireCrm(actor);
  const email = await prisma.email.findFirst({
    where: { AND: [{ id }, emailScope(actor)] },
    select: { id: true, subject: true, fromAddress: true },
  });
  if (!email) throw new ApiError(404, "NOT_FOUND");
  if (!isEmailAddress(email.fromAddress)) {
    const message =
      "This lead has no email address on file. Call the phone number instead or capture an email address.";
    throw new ApiError(422, "LEAD_HAS_NO_EMAIL", [{ field: "fromAddress", message }], message);
  }

  const subject = /^re:/i.test(email.subject) ? email.subject : `Re: ${email.subject}`;
  return sendEmail(actor, {
    to: email.fromAddress,
    subject,
    body,
    parentEmailId: email.id,
  });
}

/** Re-sanitises stored HTML before it is shown in the CRM detail view. */
export function safeBodyHtml(html: string | null): string {
  return sanitizeEmailHtml(html);
}

export { classifyEmail };
