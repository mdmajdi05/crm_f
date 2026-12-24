import type { Prisma } from "@/generated/prisma/client";
import type { Department } from "@/generated/prisma/enums";
import { safeEqualHex, sha256 } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { classifyEmail } from "@/lib/sanitize";
import { blankToNull } from "@/lib/values";
import {
  decimalToNumber,
  productInclude,
  serializeAddress,
  serializeCategory,
  serializeContact,
} from "@/modules/cms/serializer";
import { normalizeDomain } from "@/modules/cms/websites";

export interface PublicListParams {
  page?: number;
  limit?: number;
  q?: string;
  categorySlug?: string;
  typeSlug?: string;
}

const PRODUCT_INCLUDE = productInclude;

async function findWebsite(domain: string) {
  const normalized = normalizeDomain(domain);
  const website = await prisma.website.findFirst({
    where: {
      isActive: true,
      OR: [{ domain: normalized }, { domain: normalized.replace(/^www\./, "") }],
    },
    select: { id: true, domain: true, title: true, metaDescription: true, logoUrl: true },
  });
  if (!website) throw new ApiError(404, "NOT_FOUND");
  return website;
}

function pagination(params: PublicListParams, defaultLimit = 20) {
  const page = params.page && params.page > 0 ? params.page : 1;
  const limit = params.limit ? Math.min(Math.max(params.limit, 1), 100) : defaultLimit;
  return { page, limit, skip: (page - 1) * limit };
}

export function serializePublicProduct(
  product: Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>,
) {
  return {
    id: product.id,
    slug: product.slug,
    partNumber: product.partNumber,
    nsn: product.nsn ?? "",
    cage: product.cage ?? "",
    name: product.displayTitle ?? product.shortDescription ?? product.description,
    description: product.description,
    shortDescription: product.shortDescription ?? "",
    displayTitle: product.displayTitle ?? "",
    fsg: product.fsg ?? "",
    fsc: product.fsc ?? "",
    type: product.type ?? "",
    typeSlug: product.typeSlug ?? "",
    manufacturer: product.manufacturer ?? "",
    condition: product.condition ?? "",
    stockStatus: product.stockStatus ?? "",
    quantityAvailable: product.quantityAvailable,
    stock: product.quantityAvailable,
    unitPrice: decimalToNumber(product.unitPrice),
    currency: product.currency,
    category: product.category?.name ?? "",
    categorySlug: product.category?.slug ?? "",
    brand: product.brand?.name ?? "",
    brandSlug: product.brand?.slug ?? "",
    datasheetUrl: product.datasheetUrl ?? "",
    imageUrl: product.imageUrl ?? "",
    keywords: product.keywords ?? "",
    crossReferences: product.crossReferences,
    tags: product.tags,
    aliases: product.aliases,
    specifications: product.specifications ?? null,
    updatedAt: product.updatedAt,
  };
}

export async function getPublicSite(domain: string) {
  const website = await prisma.website.findFirst({
    where: {
      isActive: true,
      OR: [
        { domain: normalizeDomain(domain) },
        { domain: normalizeDomain(domain).replace(/^www\./, "") },
      ],
    },
    include: {
      contacts: { orderBy: [{ type: "asc" }, { id: "asc" }] },
      socials: { orderBy: { platform: "asc" } },
      addresses: { orderBy: { id: "asc" } },
      mailboxes: { select: { address: true, department: true } },
    },
  });
  if (!website) throw new ApiError(404, "NOT_FOUND");

  return {
    domain: website.domain,
    title: website.title,
    metaDescription: website.metaDescription ?? "",
    logoUrl: website.logoUrl ?? "",
    contacts: website.contacts.map(serializeContact),
    emails: website.contacts
      .filter((contact) => contact.type === "EMAIL")
      .map((contact) => contact.value),
    phones: website.contacts
      .filter((contact) => contact.type === "PHONE")
      .map((contact) => contact.value),
    socials: website.socials.map((social) => ({
      id: social.id,
      platform: social.platform,
      url: social.url,
    })),
    socialLinks: website.socials.map((social) => ({
      id: social.id,
      platform: social.platform,
      url: social.url,
    })),
    addresses: website.addresses.map(serializeAddress),
    mailboxes: website.mailboxes,
  };
}

export async function listPublicProducts(domain: string, params: PublicListParams) {
  const website = await findWebsite(domain);
  const { page, limit, skip } = pagination(params);

  const conditions: Prisma.ProductWhereInput[] = [{ websiteId: website.id }];
  if (params.categorySlug) conditions.push({ category: { slug: params.categorySlug } });
  if (params.typeSlug) conditions.push({ typeSlug: params.typeSlug });
  if (params.q) {
    conditions.push({
      OR: [
        { partNumber: { contains: params.q, mode: "insensitive" } },
        { description: { contains: params.q, mode: "insensitive" } },
        { shortDescription: { contains: params.q, mode: "insensitive" } },
        { displayTitle: { contains: params.q, mode: "insensitive" } },
        { keywords: { contains: params.q, mode: "insensitive" } },
        { nsn: { contains: params.q, mode: "insensitive" } },
      ],
    });
  }

  const [total, products] = await Promise.all([
    prisma.product.count({ where: { AND: conditions } }),
    prisma.product.findMany({
      where: { AND: conditions },
      include: PRODUCT_INCLUDE,
      orderBy: { partNumber: "asc" },
      skip,
      take: limit,
    }),
  ]);

  return {
    items: products.map(serializePublicProduct),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function getPublicProduct(domain: string, slug: string) {
  const website = await findWebsite(domain);
  const product = await prisma.product.findUnique({
    where: { websiteId_slug: { websiteId: website.id, slug } },
    include: PRODUCT_INCLUDE,
  });
  if (!product) throw new ApiError(404, "NOT_FOUND");
  return serializePublicProduct(product);
}

export async function listPublicCategories(domain: string) {
  const website = await findWebsite(domain);
  const categories = await prisma.category.findMany({
    where: { websiteId: website.id },
    orderBy: { name: "asc" },
  });
  return categories.map(serializeCategory);
}

export async function listPublicBrands(domain: string) {
  const website = await findWebsite(domain);
  const links = await prisma.brandWebsite.findMany({
    where: { websiteId: website.id },
    include: { brand: true },
    orderBy: { brand: { name: "asc" } },
  });

  return links.map((link) => ({
    id: link.brand.id,
    name: link.brand.name,
    slug: link.brand.slug,
    group: link.brand.group ?? "",
    description: link.brand.description ?? "",
    categories: link.brand.categories,
    aliases: link.brand.aliases,
    count: link.count,
    apps: [website.domain],
    appCounts: { [website.domain]: link.count },
  }));
}

export async function listPublicBlogs(domain: string, params: PublicListParams) {
  const website = await findWebsite(domain);
  const { page, limit, skip } = pagination(params);

  const where: Prisma.BlogWhereInput = {
    websiteId: website.id,
    status: "PUBLISHED",
    ...(params.q
      ? {
          OR: [
            { title: { contains: params.q, mode: "insensitive" } },
            { excerpt: { contains: params.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, blogs] = await Promise.all([
    prisma.blog.count({ where }),
    prisma.blog.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      skip,
      take: limit,
    }),
  ]);

  return {
    items: blogs.map((blog) => ({
      id: blog.id,
      title: blog.title,
      slug: blog.slug,
      excerpt: blog.excerpt ?? "",
      content: blog.content,
      coverUrl: blog.coverUrl ?? "",
      publishedAt: blog.publishedAt,
      updatedAt: blog.updatedAt,
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function getPublicBlog(domain: string, slug: string) {
  const website = await findWebsite(domain);
  const blog = await prisma.blog.findFirst({
    where: { websiteId: website.id, slug, status: "PUBLISHED" },
  });
  if (!blog) throw new ApiError(404, "NOT_FOUND");

  return {
    id: blog.id,
    title: blog.title,
    slug: blog.slug,
    excerpt: blog.excerpt ?? "",
    content: blog.content,
    coverUrl: blog.coverUrl ?? "",
    publishedAt: blog.publishedAt,
    updatedAt: blog.updatedAt,
  };
}

export async function getPublicPage(domain: string, path: string) {
  const website = await findWebsite(domain);
  const page = await prisma.pageMeta.findUnique({
    where: { websiteId_path: { websiteId: website.id, path } },
  });
  if (!page) throw new ApiError(404, "NOT_FOUND");

  return {
    path: page.path,
    title: page.title,
    description: page.description ?? "",
    metaDescription: page.description ?? "",
    ogImage: page.ogImage ?? "",
    ogImageUrl: page.ogImage ?? "",
  };
}

export async function listPublicPages(domain: string) {
  const website = await findWebsite(domain);
  const pages = await prisma.pageMeta.findMany({
    where: { websiteId: website.id },
    orderBy: { path: "asc" },
  });

  return pages.map((page) => ({
    path: page.path,
    title: page.title,
    description: page.description ?? "",
    metaDescription: page.description ?? "",
    ogImage: page.ogImage ?? "",
    ogImageUrl: page.ogImage ?? "",
  }));
}

export interface EnquiryInput {
  name: string;
  email: string;
  message: string;
  department: Department;
  subject?: string;
  company?: string;
  honeypot?: string;
}

/**
 * Called by the website's own server, never directly by a browser, so the API
 * key stays server-side. The website must be active and the key must match.
 */
export async function createEnquiry(domain: string, apiKey: string, input: EnquiryInput) {
  const normalized = normalizeDomain(domain);
  const website = await prisma.website.findFirst({
    where: {
      isActive: true,
      OR: [{ domain: normalized }, { domain: normalized.replace(/^www\./, "") }],
    },
    select: {
      id: true,
      domain: true,
      apiKeyHash: true,
      mailboxes: { select: { address: true, department: true } },
    },
  });

  if (!website) throw new ApiError(404, "NOT_FOUND");
  if (!website.apiKeyHash || !apiKey || !safeEqualHex(sha256(apiKey), website.apiKeyHash)) {
    throw new ApiError(401, "INVALID_API_KEY");
  }

  // A filled honeypot looks like success to the bot and stores nothing.
  if (blankToNull(input.company) || blankToNull(input.honeypot)) {
    return { ok: true };
  }

  const mailbox = website.mailboxes.find((item) => item.department === input.department);
  const toAddress = mailbox?.address ?? `no-reply@${website.domain}`;
  const subject = input.subject?.trim() || `Website enquiry from ${input.name.trim()}`;
  const category = classifyEmail(subject, input.message);

  await prisma.email.create({
    data: {
      websiteId: website.id,
      source: "FORM",
      fromAddress: input.email,
      fromName: input.name.trim(),
      toAddress,
      subject,
      textBody: input.message,
      category,
      department: input.department,
      label: "UNREVIEWED",
      leadStatus: category === "LEAD" ? "NEW" : null,
    },
  });

  return { ok: true };
}
