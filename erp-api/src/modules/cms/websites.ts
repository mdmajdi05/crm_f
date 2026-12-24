import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { type SessionUser, sha256 } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { blankToNull } from "@/lib/values";
import { requireCms } from "./policy";
import { serializeWebsite, type WebsiteRow, websiteInclude } from "./serializer";

export interface ListParams {
  page?: number;
  limit?: number;
  q?: string;
  sort?: string;
  order?: "asc" | "desc";
}

export function normalizeDomain(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
}

function pagination(params: ListParams, defaultLimit = 20) {
  const page = params.page && params.page > 0 ? params.page : 1;
  const limit = params.limit ? Math.min(Math.max(params.limit, 1), 100) : defaultLimit;
  return { page, limit, skip: (page - 1) * limit };
}

export async function listWebsites(actor: SessionUser, params: ListParams) {
  requireCms(actor);
  const { page, limit, skip } = pagination(params);

  const where = params.q
    ? {
        OR: [
          { domain: { contains: params.q, mode: "insensitive" as const } },
          { title: { contains: params.q, mode: "insensitive" as const } },
        ],
      }
    : {};

  const [total, websites] = await Promise.all([
    prisma.website.count({ where }),
    prisma.website.findMany({
      where,
      include: websiteInclude,
      orderBy: [{ isActive: "desc" }, { domain: "asc" }],
      skip,
      take: limit,
    }),
  ]);

  return { items: websites.map(serializeWebsite), meta: { page, limit, total } };
}

export async function getWebsite(actor: SessionUser, id: string) {
  requireCms(actor);
  const website = await prisma.website.findUnique({ where: { id }, include: websiteInclude });
  if (!website) throw new ApiError(404, "NOT_FOUND");
  return serializeWebsite(website);
}

function domainConflict(): ApiError {
  return new ApiError(409, "CONFLICT", [
    { field: "domain", message: "A website with this domain already exists" },
  ]);
}

/** Ensures the website exists. Inactive (draft/offline) sites stay editable. */
export async function requireWebsite(id: string) {
  const website = await prisma.website.findUnique({
    where: { id },
    select: { id: true, domain: true },
  });
  if (!website) throw new ApiError(404, "NOT_FOUND");
  return website;
}

export interface CreateWebsiteInput {
  domain: string;
  title: string;
  metaDescription?: string;
  logoUrl?: string;
  logoPublicId?: string;
  isActive?: boolean;
}

export async function createWebsite(actor: SessionUser, input: CreateWebsiteInput) {
  requireCms(actor);
  const domain = normalizeDomain(input.domain);

  const existing = await prisma.website.findUnique({ where: { domain }, select: { id: true } });
  if (existing) throw domainConflict();

  let website: WebsiteRow;
  try {
    website = await prisma.website.create({
      data: {
        domain,
        title: input.title.trim(),
        metaDescription: blankToNull(input.metaDescription),
        logoUrl: blankToNull(input.logoUrl),
        logoPublicId: blankToNull(input.logoPublicId),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: websiteInclude,
    });
  } catch (error) {
    // Two requests can pass the existence check together; the unique index is
    // the real guard.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw domainConflict();
    }
    throw error;
  }

  await audit({
    actorId: actor.id,
    action: "website.create",
    entity: "Website",
    entityId: website.id,
    meta: { domain },
  });

  return serializeWebsite(website);
}

export interface UpdateWebsiteInput {
  domain?: string;
  title?: string;
  metaDescription?: string | null;
  isActive?: boolean;
  logoUrl?: string | null;
  logoPublicId?: string | null;
}

export async function updateWebsite(actor: SessionUser, id: string, input: UpdateWebsiteInput) {
  requireCms(actor);
  await requireWebsite(id);

  let website: WebsiteRow;
  try {
    website = await prisma.website.update({
      where: { id },
      data: {
        ...(input.domain !== undefined ? { domain: normalizeDomain(input.domain) } : {}),
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.metaDescription !== undefined
          ? { metaDescription: blankToNull(input.metaDescription) }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.logoUrl !== undefined ? { logoUrl: blankToNull(input.logoUrl) } : {}),
        ...(input.logoPublicId !== undefined
          ? { logoPublicId: blankToNull(input.logoPublicId) }
          : {}),
      },
      include: websiteInclude,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw domainConflict();
    }
    throw error;
  }

  await audit({
    actorId: actor.id,
    action: "website.update",
    entity: "Website",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });

  return serializeWebsite(website);
}

/** Takes the website offline without removing its catalogue or content. */
export async function deactivateWebsite(actor: SessionUser, id: string) {
  requireCms(actor);
  await requireWebsite(id);

  const website = await prisma.website.update({
    where: { id },
    data: { isActive: false },
    include: websiteInclude,
  });

  await audit({
    actorId: actor.id,
    action: "website.deactivate",
    entity: "Website",
    entityId: id,
  });

  return serializeWebsite(website);
}

/**
 * Permanently removes a website and the content that belongs to it (catalogue,
 * blog, pages, contacts, mailboxes and any inbound emails). This is a hard
 * delete; use PATCH `{ isActive: false }` to take a site offline temporarily.
 */
export async function deleteWebsite(actor: SessionUser, id: string) {
  requireCms(actor);
  const website = await requireWebsite(id);

  await prisma.$transaction(async (tx) => {
    const emailIds = (
      await tx.email.findMany({ where: { websiteId: id }, select: { id: true } })
    ).map((email) => email.id);

    if (emailIds.length > 0) {
      await tx.outboundEmail.deleteMany({ where: { parentEmailId: { in: emailIds } } });
      await tx.task.updateMany({ where: { emailId: { in: emailIds } }, data: { emailId: null } });
      await tx.email.deleteMany({ where: { id: { in: emailIds } } });
    }

    await tx.website.delete({ where: { id } });
  });

  await audit({
    actorId: actor.id,
    action: "website.delete",
    entity: "Website",
    entityId: id,
    meta: { domain: website.domain },
  });

  return { ok: true } as const;
}

/** Aggregate counts for the CMS landing page. */
export async function getCmsSummary(actor: SessionUser) {
  requireCms(actor);
  const [websites, live, products, blogs, published, mailboxes] = await Promise.all([
    prisma.website.count(),
    prisma.website.count({ where: { isActive: true } }),
    prisma.product.count(),
    prisma.blog.count(),
    prisma.blog.count({ where: { status: "PUBLISHED" } }),
    prisma.mailbox.count(),
  ]);
  return { websites, live, products, blogs, published, mailboxes };
}

/**
 * Rotates the API key used by the public website's server. Only the hash is
 * stored; the plaintext is returned once and cannot be read again.
 */
export async function rotateApiKey(actor: SessionUser, id: string) {
  requireCms(actor);
  await requireWebsite(id);

  const apiKey = `erp_${randomBytes(32).toString("base64url")}`;
  await prisma.website.update({ where: { id }, data: { apiKeyHash: sha256(apiKey) } });

  await audit({
    actorId: actor.id,
    action: "website.rotate_api_key",
    entity: "Website",
    entityId: id,
  });

  return { websiteId: id, apiKey, shownOnce: true };
}
