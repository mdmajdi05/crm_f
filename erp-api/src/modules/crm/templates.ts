import type { Department } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { requireCrm, requireCrmAdmin } from "./policy";
import { serializeTemplate } from "./serializer";

export async function listTemplates(actor: SessionUser, filters: { department?: Department }) {
  requireCrm(actor);

  const templates = await prisma.emailTemplate.findMany({
    where: filters.department
      ? { OR: [{ department: filters.department }, { department: null }] }
      : {},
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });

  return templates.map(serializeTemplate);
}

export interface CreateTemplateInput {
  name: string;
  subject: string;
  body: string;
  department?: Department | null;
}

export async function createTemplate(actor: SessionUser, input: CreateTemplateInput) {
  requireCrmAdmin(actor);

  const template = await prisma.emailTemplate.create({
    data: {
      name: input.name.trim(),
      subject: input.subject.trim(),
      body: input.body,
      department: input.department ?? null,
      isDefault: false,
    },
  });

  await audit({
    actorId: actor.id,
    action: "template.create",
    entity: "EmailTemplate",
    entityId: template.id,
  });

  return serializeTemplate(template);
}

export interface UpdateTemplateInput {
  name?: string;
  subject?: string;
  body?: string;
  department?: Department | null;
}

export async function updateTemplate(actor: SessionUser, id: string, input: UpdateTemplateInput) {
  requireCrmAdmin(actor);

  const existing = await prisma.emailTemplate.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");

  const template = await prisma.emailTemplate.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.subject !== undefined ? { subject: input.subject.trim() } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.department !== undefined ? { department: input.department } : {}),
    },
  });

  await audit({
    actorId: actor.id,
    action: "template.update",
    entity: "EmailTemplate",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });

  return serializeTemplate(template);
}

export async function deleteTemplate(actor: SessionUser, id: string) {
  requireCrmAdmin(actor);

  const existing = await prisma.emailTemplate.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");

  await prisma.emailTemplate.delete({ where: { id } });

  await audit({
    actorId: actor.id,
    action: "template.delete",
    entity: "EmailTemplate",
    entityId: id,
  });

  return { ok: true };
}
