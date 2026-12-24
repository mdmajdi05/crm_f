import type { Prisma } from "@/generated/prisma/client";
import { sanitizeEmailHtml, textFromHtml } from "@/lib/sanitize";

export const emailListSelect = {
  id: true,
  subject: true,
  fromAddress: true,
  fromName: true,
  toAddress: true,
  receivedAt: true,
  websiteId: true,
  category: true,
  department: true,
  label: true,
  leadStatus: true,
  teamId: true,
  assigneeId: true,
  source: true,
  textBody: true,
  htmlBody: true,
  website: { select: { domain: true } },
} satisfies Prisma.EmailSelect;

export type EmailListRow = Prisma.EmailGetPayload<{ select: typeof emailListSelect }>;

export const emailDetailInclude = {
  website: { select: { id: true, domain: true, title: true } },
  team: { select: { id: true, name: true, leaderId: true, adminId: true, department: true } },
  assignee: { select: { id: true, name: true, email: true } },
  attachments: { orderBy: { id: "asc" } },
  assignments: { orderBy: { createdAt: "desc" } },
  replies: { orderBy: { createdAt: "asc" }, include: { sentBy: { select: { name: true } } } },
  tasks: { select: { id: true, title: true, status: true } },
} satisfies Prisma.EmailInclude;

export type EmailDetailRow = Prisma.EmailGetPayload<{ include: typeof emailDetailInclude }>;

export function emailPreview(email: { textBody: string | null; htmlBody: string | null }): string {
  const text = email.textBody?.trim() || textFromHtml(email.htmlBody);
  return text.length > 180 ? `${text.slice(0, 177)}...` : text;
}

export function serializeEmailListItem(email: EmailListRow) {
  return {
    id: email.id,
    subject: email.subject,
    fromName: email.fromName ?? email.fromAddress,
    fromEmail: email.fromAddress,
    toEmail: email.toAddress,
    receivedAt: email.receivedAt,
    websiteId: email.websiteId,
    websiteDomain: email.website.domain,
    category: email.category,
    department: email.department,
    label: email.label,
    teamId: email.teamId,
    assigneeId: email.assigneeId,
    source: email.source,
    leadStatus: email.leadStatus,
    preview: emailPreview(email),
  };
}

export function serializeEmailDetail(email: EmailDetailRow, userNames: Map<string, string>) {
  return {
    id: email.id,
    subject: email.subject,
    fromName: email.fromName ?? email.fromAddress,
    fromEmail: email.fromAddress,
    toEmail: email.toAddress,
    receivedAt: email.receivedAt,
    websiteId: email.websiteId,
    websiteDomain: email.website.domain,
    category: email.category,
    department: email.department,
    label: email.label,
    leadStatus: email.leadStatus,
    teamId: email.teamId,
    teamName: email.team?.name ?? null,
    assigneeId: email.assigneeId,
    assigneeName: email.assignee?.name ?? null,
    source: email.source,
    messageId: email.messageId,
    resendEmailId: email.resendEmailId,
    textBody: email.textBody,
    bodyHtml: sanitizeEmailHtml(email.htmlBody),
    preview: emailPreview(email),
    attachments: email.attachments.map((attachment) => ({
      id: attachment.id,
      name: attachment.fileName,
      mime: attachment.mimeType,
      size: attachment.size,
      downloadUrl: `/api/v1/crm/emails/${email.id}/attachments/${attachment.id}`,
    })),
    replies: email.replies.map((reply) => ({
      id: reply.id,
      fromName: reply.sentBy.name,
      sentById: reply.sentById,
      body: reply.body,
      sentAt: reply.createdAt,
    })),
    assignmentHistory: email.assignments.map((assignment) => ({
      id: assignment.id,
      teamId: assignment.teamId,
      assigneeId: assignment.assigneeId,
      assignedById: assignment.assignedById,
      toName: assignment.assigneeId
        ? (userNames.get(assignment.assigneeId) ?? "Unknown user")
        : null,
      byName: userNames.get(assignment.assignedById) ?? "Unknown user",
      at: assignment.createdAt,
    })),
    linkedTasks: email.tasks,
  };
}

export const teamInclude = {
  leader: { select: { id: true, name: true, email: true } },
  admin: { select: { id: true, name: true, email: true } },
  members: {
    select: { userId: true, user: { select: { id: true, name: true, email: true, status: true } } },
    orderBy: { userId: "asc" },
  },
} satisfies Prisma.TeamInclude;

export type TeamRow = Prisma.TeamGetPayload<{ include: typeof teamInclude }>;

export function serializeTeam(
  team: TeamRow,
  extras: { openEmails?: number; openTasks?: number } = {},
) {
  return {
    id: team.id,
    name: team.name,
    type: team.department,
    department: team.department,
    leaderId: team.leaderId,
    adminId: team.adminId,
    leaderName: team.leader.name,
    adminName: team.admin.name,
    memberIds: team.members.map((member) => member.userId),
    members: team.members.map((member) => ({ userId: member.userId, ...member.user })),
    active: team.isActive,
    isActive: team.isActive,
    createdAt: team.createdAt,
    ...(extras.openEmails !== undefined ? { openEmails: extras.openEmails } : {}),
    ...(extras.openTasks !== undefined ? { openTasks: extras.openTasks } : {}),
  };
}

export const taskInclude = {
  assignee: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  team: { select: { id: true, name: true } },
  email: { select: { id: true, subject: true } },
} satisfies Prisma.TaskInclude;

export type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

export function serializeTask(task: TaskRow) {
  return {
    id: task.id,
    title: task.title,
    description: task.description ?? "",
    status: task.status,
    priority: task.priority,
    dueAt: task.dueAt,
    dueDate: task.dueAt,
    assigneeId: task.assigneeId,
    assigneeName: task.assignee.name,
    createdById: task.createdById,
    createdByName: task.createdBy.name,
    teamId: task.teamId,
    teamName: task.team?.name ?? null,
    emailId: task.emailId,
    emailSubject: task.email?.subject ?? null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

export function serializeTemplate(template: {
  id: string;
  name: string;
  subject: string;
  body: string;
  department: string | null;
  isDefault: boolean;
}) {
  return {
    id: template.id,
    name: template.name,
    subject: template.subject,
    body: template.body,
    department: template.department,
    isDefault: template.isDefault,
  };
}
