import type { Prisma } from "@/generated/prisma/client";

export function decimalToNumber(value: Prisma.Decimal | null): number | null {
  return value === null ? null : Number(value.toString());
}

export const websiteInclude = {
  mailboxes: { orderBy: { address: "asc" } },
  socials: { orderBy: { platform: "asc" } },
  contacts: { orderBy: [{ type: "asc" }, { id: "asc" }] },
  addresses: { orderBy: { id: "asc" } },
  _count: { select: { products: true, categories: true, blogs: true } },
} satisfies Prisma.WebsiteInclude;

export type WebsiteRow = Prisma.WebsiteGetPayload<{ include: typeof websiteInclude }>;

export function serializeAddress(address: {
  id: string;
  websiteId: string;
  label: string | null;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  postalCode: string | null;
  country: string;
}) {
  return {
    id: address.id,
    websiteId: address.websiteId,
    label: address.label ?? "",
    line1: address.line1,
    line2: address.line2 ?? "",
    city: address.city,
    state: address.state ?? "",
    postalCode: address.postalCode ?? "",
    country: address.country,
    formatted: [
      address.line1,
      address.line2,
      address.city,
      address.state,
      address.postalCode,
      address.country,
    ]
      .filter(Boolean)
      .join(", "),
  };
}

export function serializeMailbox(mailbox: {
  id: string;
  websiteId: string;
  address: string;
  department: "SALES" | "PURCHASE";
}) {
  return {
    id: mailbox.id,
    websiteId: mailbox.websiteId,
    address: mailbox.address,
    type: mailbox.department,
    department: mailbox.department,
  };
}

export function serializeContact(contact: {
  id: string;
  websiteId: string;
  type: "EMAIL" | "PHONE";
  label: string | null;
  value: string;
}) {
  return {
    id: contact.id,
    websiteId: contact.websiteId,
    type: contact.type,
    kind: contact.type,
    label: contact.label ?? "",
    value: contact.value,
  };
}

export function serializeWebsite(website: WebsiteRow) {
  return {
    id: website.id,
    domain: website.domain,
    title: website.title,
    metaDescription: website.metaDescription ?? "",
    logoUrl: website.logoUrl ?? "",
    logoPublicId: website.logoPublicId ?? null,
    isActive: website.isActive,
    status: website.isActive ? "LIVE" : "DRAFT",
    hasApiKey: Boolean(website.apiKeyHash),
    mailboxes: website.mailboxes.map(serializeMailbox),
    socials: website.socials.map((social) => ({
      id: social.id,
      websiteId: social.websiteId,
      platform: social.platform,
      url: social.url,
    })),
    socialLinks: website.socials.map((social) => ({
      id: social.id,
      platform: social.platform,
      url: social.url,
    })),
    contacts: website.contacts.map(serializeContact),
    emails: website.contacts
      .filter((contact) => contact.type === "EMAIL")
      .map((contact) => contact.value),
    phones: website.contacts
      .filter((contact) => contact.type === "PHONE")
      .map((contact) => contact.value),
    addresses: website.addresses.map(serializeAddress),
    _count: {
      products: website._count.products,
      categories: website._count.categories,
      blogs: website._count.blogs,
    },
    createdAt: website.createdAt.toISOString(),
  };
}

export const brandInclude = {
  websites: {
    include: { website: { select: { id: true, domain: true, isActive: true } } },
    orderBy: { websiteId: "asc" },
  },
} satisfies Prisma.BrandInclude;

export type BrandRow = Prisma.BrandGetPayload<{ include: typeof brandInclude }>;

export function serializeBrand(brand: BrandRow) {
  const appCounts: Record<string, number> = {};
  for (const link of brand.websites) appCounts[link.website.domain] = link.count;

  return {
    id: brand.id,
    name: brand.name,
    slug: brand.slug,
    group: brand.group ?? "",
    description: brand.description ?? "",
    categories: brand.categories,
    categoryIds: brand.categories,
    aliases: brand.aliases,
    count: brand.websites.reduce((total, link) => total + link.count, 0),
    apps: brand.websites.map((link) => link.website.domain),
    appCounts,
    websites: brand.websites.map((link) => ({ websiteId: link.websiteId })),
    websiteIds: brand.websites.map((link) => link.websiteId),
  };
}

export const productInclude = {
  category: { select: { id: true, name: true, slug: true } },
  brand: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.ProductInclude;

export type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export function serializeProduct(product: ProductRow) {
  const price = decimalToNumber(product.unitPrice);
  return {
    id: product.id,
    websiteId: product.websiteId,
    slug: product.slug,
    partNumber: product.partNumber,
    nsn: product.nsn ?? "",
    cage: product.cage ?? "",
    name: product.displayTitle ?? product.shortDescription ?? product.description,
    description: product.description,
    shortDescription: product.shortDescription ?? "",
    recordDescription: product.recordDescription ?? "",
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
    unitPrice: price,
    price,
    currency: product.currency,
    categoryId: product.categoryId,
    categorySlug: product.category?.slug ?? "",
    category: product.category?.name ?? "",
    brandId: product.brandId,
    brandSlug: product.brand?.slug ?? "",
    brand: product.brand?.name ?? "",
    datasheetUrl: product.datasheetUrl ?? "",
    datasheetPublicId: product.datasheetPublicId ?? null,
    imageUrl: product.imageUrl ?? "",
    imagePublicId: product.imagePublicId ?? null,
    keywords: product.keywords ?? "",
    crossReferences: product.crossReferences,
    tags: product.tags,
    aliases: product.aliases,
    features: product.tags,
    specifications: product.specifications ?? null,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

export function serializeCategory(category: {
  id: string;
  websiteId: string;
  name: string;
  slug: string;
  group: string | null;
  description: string | null;
  partCount: number;
  image: string | null;
  imagePublicId: string | null;
  icon: string | null;
  features: string[];
}) {
  return {
    id: category.id,
    websiteId: category.websiteId,
    name: category.name,
    slug: category.slug,
    group: category.group ?? "",
    description: category.description ?? "",
    partCount: category.partCount,
    image: category.image ?? "",
    imageUrl: category.image ?? "",
    imagePublicId: category.imagePublicId ?? null,
    icon: category.icon ?? "",
    features: category.features,
  };
}

export function serializeBlog(blog: {
  id: string;
  websiteId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  coverUrl: string | null;
  coverPublicId: string | null;
  status: "DRAFT" | "PUBLISHED";
  publishedAt: Date | null;
  updatedAt: Date;
}) {
  return {
    id: blog.id,
    websiteId: blog.websiteId,
    title: blog.title,
    slug: blog.slug,
    excerpt: blog.excerpt ?? "",
    content: blog.content,
    coverUrl: blog.coverUrl ?? "",
    coverPublicId: blog.coverPublicId ?? null,
    status: blog.status,
    publishedAt: blog.publishedAt,
    updatedAt: blog.updatedAt,
  };
}

export function serializePage(page: {
  id: string;
  websiteId: string;
  path: string;
  title: string;
  description: string | null;
  ogImage: string | null;
}) {
  return {
    id: page.id,
    websiteId: page.websiteId,
    path: page.path,
    title: page.title,
    description: page.description ?? "",
    metaDescription: page.description ?? "",
    ogImage: page.ogImage ?? "",
    ogImageUrl: page.ogImage ?? "",
    updatedAt: null,
  };
}

export function serializeSocial(social: {
  id: string;
  websiteId: string;
  platform: string;
  url: string;
}) {
  return {
    id: social.id,
    websiteId: social.websiteId,
    platform: social.platform,
    url: social.url,
    type: social.platform,
  };
}
