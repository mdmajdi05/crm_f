import { Prisma } from "@/generated/prisma/client";
import type { PublishState } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { destroyAsset } from "@/lib/cloudinary";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { sanitizeBlogHtml } from "@/lib/sanitize";
import { blankToNull, slugify } from "@/lib/values";
import { requireCms } from "./policy";
import {
  productInclude,
  serializeAddress,
  serializeBlog,
  serializeCategory,
  serializeContact,
  serializeMailbox,
  serializePage,
  serializeProduct,
  serializeSocial,
} from "./serializer";
import {
  addressCreateRules,
  addressListRules,
  addressUpdateRules,
  blogCreateRules,
  blogListRules,
  blogUpdateRules,
  categoryCreateRules,
  categoryListRules,
  categoryUpdateRules,
  contactCreateRules,
  contactListRules,
  contactUpdateRules,
  mailboxCreateRules,
  mailboxListRules,
  mailboxUpdateRules,
  pageCreateRules,
  pageListRules,
  pageUpdateRules,
  productCreateRules,
  productListRules,
  productUpdateRules,
  socialCreateRules,
  socialListRules,
  socialUpdateRules,
} from "./validators";
import { requireWebsite } from "./websites";

export const RESOURCE_NAMES = [
  "products",
  "categories",
  "blogs",
  "pages",
  "socials",
  "contacts",
  "addresses",
  "mailboxes",
] as const;

export type ResourceName = (typeof RESOURCE_NAMES)[number];

export interface ResourceListParams {
  page?: number;
  limit?: number;
  q?: string;
  sort?: string;
  order?: "asc" | "desc";
  [key: string]: string | number | undefined;
}

interface ResourceDefinition {
  listRules: import("express-validator").ContextRunner[];
  createRules: import("express-validator").ContextRunner[];
  updateRules: import("express-validator").ContextRunner[];
  list(
    actor: SessionUser,
    websiteId: string,
    params: ResourceListParams,
  ): Promise<{ items: unknown[]; meta: { page: number; limit: number; total: number } }>;
  get(actor: SessionUser, websiteId: string, id: string): Promise<unknown>;
  create(actor: SessionUser, websiteId: string, input: Record<string, unknown>): Promise<unknown>;
  update(
    actor: SessionUser,
    websiteId: string,
    id: string,
    input: Record<string, unknown>,
  ): Promise<unknown>;
  remove(actor: SessionUser, websiteId: string, id: string): Promise<{ ok: true }>;
}

function pagination(params: ResourceListParams) {
  const page = params.page && Number(params.page) > 0 ? Number(params.page) : 1;
  const limit = params.limit ? Math.min(Math.max(Number(params.limit), 1), 100) : 20;
  return { page, limit, skip: (page - 1) * limit };
}

function resolveOrder(
  params: ResourceListParams,
  allowed: Record<string, string>,
  fallback: Prisma.ProductOrderByWithRelationInput | Record<string, "asc" | "desc">,
): Record<string, "asc" | "desc"> {
  const order = params.order === "asc" ? "asc" : "desc";
  if (!params.sort) return fallback as Record<string, "asc" | "desc">;

  const field = allowed[params.sort];
  if (!field) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "sort", message: `Sort must be one of: ${Object.keys(allowed).join(", ")}` },
    ]);
  }
  return { [field]: order };
}

function like(q: string | undefined, fields: string[]): Prisma.ProductWhereInput[] {
  if (!q) return [];
  return [
    {
      OR: fields.map((field) => ({
        [field]: { contains: q, mode: "insensitive" as const },
      })) as Prisma.ProductWhereInput[],
    },
  ];
}

/* --------------------------------- Products -------------------------------- */

interface ProductInput {
  slug?: string;
  partNumber: string;
  description: string;
  name?: string;
  nsn?: string | null;
  cage?: string | null;
  shortDescription?: string | null;
  recordDescription?: string | null;
  displayTitle?: string | null;
  fsg?: string | null;
  fsc?: string | null;
  type?: string | null;
  typeSlug?: string | null;
  manufacturer?: string | null;
  condition?: string | null;
  stockStatus?: string | null;
  currency?: string;
  keywords?: string | null;
  categoryId?: string | null;
  categorySlug?: string | null;
  brandId?: string | null;
  brandSlug?: string | null;
  datasheetUrl?: string | null;
  datasheetPublicId?: string | null;
  imageUrl?: string | null;
  imagePublicId?: string | null;
  quantityAvailable?: number;
  unitPrice?: number | null;
  crossReferences?: string[];
  tags?: string[];
  aliases?: string[];
  specifications?: Record<string, unknown> | null;
}

async function resolveProductRefs(websiteId: string, input: ProductInput) {
  let categoryId: string | null = null;
  if (input.categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: input.categoryId, websiteId },
      select: { id: true },
    });
    if (!category) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "categoryId", message: "Category does not belong to this website" },
      ]);
    }
    categoryId = category.id;
  } else if (input.categorySlug) {
    const category = await prisma.category.findUnique({
      where: { websiteId_slug: { websiteId, slug: input.categorySlug } },
      select: { id: true },
    });
    if (!category) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "categorySlug", message: "Unknown category" },
      ]);
    }
    categoryId = category.id;
  }

  let brandId: string | null = null;
  if (input.brandId) {
    const brand = await prisma.brand.findUnique({
      where: { id: input.brandId },
      select: { id: true },
    });
    if (!brand) {
      throw new ApiError(422, "VALIDATION_ERROR", [{ field: "brandId", message: "Unknown brand" }]);
    }
    brandId = brand.id;
  } else if (input.brandSlug) {
    const brand = await prisma.brand.findUnique({
      where: { slug: input.brandSlug },
      select: { id: true },
    });
    if (!brand) {
      throw new ApiError(422, "VALIDATION_ERROR", [
        { field: "brandSlug", message: "Unknown brand" },
      ]);
    }
    brandId = brand.id;
  }

  return { categoryId, brandId };
}

function specificationsValue(
  value: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.DbNull;
  return value as Prisma.InputJsonValue;
}

const products: ResourceDefinition = {
  listRules: productListRules,
  createRules: productCreateRules,
  updateRules: productUpdateRules,

  async list(_actor, websiteId, params) {
    const { page, limit, skip } = pagination(params);
    const conditions: Prisma.ProductWhereInput[] = [{ websiteId }];
    if (params.categorySlug) conditions.push({ category: { slug: String(params.categorySlug) } });
    if (params.typeSlug) conditions.push({ typeSlug: String(params.typeSlug) });
    if (params.brandSlug) conditions.push({ brand: { slug: String(params.brandSlug) } });
    conditions.push(
      ...like(params.q, [
        "partNumber",
        "description",
        "shortDescription",
        "displayTitle",
        "keywords",
        "nsn",
      ]),
    );

    const orderBy = resolveOrder(
      params,
      {
        partNumber: "partNumber",
        description: "description",
        unitPrice: "unitPrice",
        quantityAvailable: "quantityAvailable",
        createdAt: "createdAt",
        updatedAt: "updatedAt",
      },
      { partNumber: "asc" },
    ) as Prisma.ProductOrderByWithRelationInput;

    const [total, items] = await Promise.all([
      prisma.product.count({ where: { AND: conditions } }),
      prisma.product.findMany({
        where: { AND: conditions },
        include: productInclude,
        orderBy,
        skip,
        take: limit,
      }),
    ]);

    return { items: items.map(serializeProduct), meta: { page, limit, total } };
  },

  async get(_actor, websiteId, id) {
    const product = await prisma.product.findFirst({
      where: { id, websiteId },
      include: productInclude,
    });
    if (!product) throw new ApiError(404, "NOT_FOUND");
    return serializeProduct(product);
  },

  async create(actor, websiteId, raw) {
    const input = raw as unknown as ProductInput;
    const { categoryId, brandId } = await resolveProductRefs(websiteId, input);
    const slug = input.slug?.trim() || slugify(input.partNumber);

    const product = await prisma.product.create({
      data: {
        websiteId,
        categoryId,
        brandId,
        slug,
        partNumber: input.partNumber.trim(),
        description: input.description,
        nsn: blankToNull(input.nsn),
        cage: blankToNull(input.cage),
        shortDescription: blankToNull(input.shortDescription),
        recordDescription: blankToNull(input.recordDescription),
        displayTitle: blankToNull(input.displayTitle) ?? blankToNull(input.name),
        fsg: blankToNull(input.fsg),
        fsc: blankToNull(input.fsc),
        type: blankToNull(input.type),
        typeSlug: blankToNull(input.typeSlug),
        manufacturer: blankToNull(input.manufacturer),
        condition: blankToNull(input.condition),
        stockStatus: blankToNull(input.stockStatus),
        keywords: blankToNull(input.keywords),
        currency: input.currency?.toUpperCase() || "USD",
        quantityAvailable: input.quantityAvailable ?? 0,
        unitPrice: input.unitPrice ?? null,
        crossReferences: input.crossReferences ?? [],
        tags: input.tags ?? [],
        aliases: input.aliases ?? [],
        specifications: specificationsValue(input.specifications),
        datasheetUrl: blankToNull(input.datasheetUrl),
        datasheetPublicId: blankToNull(input.datasheetPublicId),
        imageUrl: blankToNull(input.imageUrl),
        imagePublicId: blankToNull(input.imagePublicId),
      },
      include: productInclude,
    });

    await audit({
      actorId: actor.id,
      action: "product.create",
      entity: "Product",
      entityId: product.id,
      meta: { websiteId },
    });

    return serializeProduct(product);
  },

  async update(actor, websiteId, id, raw) {
    const existing = await prisma.product.findFirst({
      where: { id, websiteId },
      select: { id: true, imagePublicId: true, datasheetPublicId: true },
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND");

    const input = raw as unknown as Partial<ProductInput>;
    const touchesCategory = input.categoryId !== undefined || input.categorySlug !== undefined;
    const touchesBrand = input.brandId !== undefined || input.brandSlug !== undefined;
    const resolved =
      touchesCategory || touchesBrand
        ? await resolveProductRefs(websiteId, input as ProductInput)
        : null;

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(touchesCategory ? { categoryId: resolved?.categoryId ?? null } : {}),
        ...(touchesBrand ? { brandId: resolved?.brandId ?? null } : {}),
        ...(input.slug !== undefined ? { slug: input.slug.trim() } : {}),
        ...(input.partNumber !== undefined ? { partNumber: input.partNumber.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.nsn !== undefined ? { nsn: blankToNull(input.nsn) } : {}),
        ...(input.cage !== undefined ? { cage: blankToNull(input.cage) } : {}),
        ...(input.shortDescription !== undefined
          ? { shortDescription: blankToNull(input.shortDescription) }
          : {}),
        ...(input.recordDescription !== undefined
          ? { recordDescription: blankToNull(input.recordDescription) }
          : {}),
        ...(input.displayTitle !== undefined || input.name !== undefined
          ? { displayTitle: blankToNull(input.displayTitle) ?? blankToNull(input.name) }
          : {}),
        ...(input.fsg !== undefined ? { fsg: blankToNull(input.fsg) } : {}),
        ...(input.fsc !== undefined ? { fsc: blankToNull(input.fsc) } : {}),
        ...(input.type !== undefined ? { type: blankToNull(input.type) } : {}),
        ...(input.typeSlug !== undefined ? { typeSlug: blankToNull(input.typeSlug) } : {}),
        ...(input.manufacturer !== undefined
          ? { manufacturer: blankToNull(input.manufacturer) }
          : {}),
        ...(input.condition !== undefined ? { condition: blankToNull(input.condition) } : {}),
        ...(input.stockStatus !== undefined ? { stockStatus: blankToNull(input.stockStatus) } : {}),
        ...(input.keywords !== undefined ? { keywords: blankToNull(input.keywords) } : {}),
        ...(input.currency !== undefined ? { currency: input.currency.toUpperCase() } : {}),
        ...(input.quantityAvailable !== undefined
          ? { quantityAvailable: input.quantityAvailable }
          : {}),
        ...(input.unitPrice !== undefined ? { unitPrice: input.unitPrice } : {}),
        ...(input.crossReferences !== undefined ? { crossReferences: input.crossReferences } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.aliases !== undefined ? { aliases: input.aliases } : {}),
        ...(input.specifications !== undefined
          ? { specifications: specificationsValue(input.specifications) }
          : {}),
        ...(input.datasheetUrl !== undefined
          ? { datasheetUrl: blankToNull(input.datasheetUrl) }
          : {}),
        ...(input.datasheetPublicId !== undefined
          ? { datasheetPublicId: blankToNull(input.datasheetPublicId) }
          : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: blankToNull(input.imageUrl) } : {}),
        ...(input.imagePublicId !== undefined
          ? { imagePublicId: blankToNull(input.imagePublicId) }
          : {}),
      },
      include: productInclude,
    });

    if (
      input.imagePublicId !== undefined &&
      existing.imagePublicId &&
      existing.imagePublicId !== input.imagePublicId
    ) {
      await destroyAsset(existing.imagePublicId, "products");
    }
    if (
      input.datasheetPublicId !== undefined &&
      existing.datasheetPublicId &&
      existing.datasheetPublicId !== input.datasheetPublicId
    ) {
      await destroyAsset(existing.datasheetPublicId, "datasheets");
    }

    await audit({
      actorId: actor.id,
      action: "product.update",
      entity: "Product",
      entityId: id,
      meta: { websiteId, fields: Object.keys(raw) },
    });

    return serializeProduct(product);
  },

  async remove(actor, websiteId, id) {
    const product = await prisma.product.findFirst({
      where: { id, websiteId },
      select: { id: true, imagePublicId: true, datasheetPublicId: true },
    });
    if (!product) throw new ApiError(404, "NOT_FOUND");

    await prisma.product.delete({ where: { id } });

    if (product.imagePublicId) await destroyAsset(product.imagePublicId, "products");
    if (product.datasheetPublicId) await destroyAsset(product.datasheetPublicId, "datasheets");

    await audit({
      actorId: actor.id,
      action: "product.delete",
      entity: "Product",
      entityId: id,
      meta: { websiteId },
    });

    return { ok: true } as const;
  },
};

/* -------------------------------- Categories ------------------------------- */

interface CategoryInput {
  name: string;
  slug?: string;
  group?: string | null;
  description?: string | null;
  image?: string | null;
  imageUrl?: string | null;
  imagePublicId?: string | null;
  icon?: string | null;
  partCount?: number;
  features?: string[];
}

const categories: ResourceDefinition = {
  listRules: categoryListRules,
  createRules: categoryCreateRules,
  updateRules: categoryUpdateRules,

  async list(_actor, websiteId, params) {
    const { page, limit, skip } = pagination(params);
    const where: Prisma.CategoryWhereInput = {
      websiteId,
      ...(params.group ? { group: String(params.group) } : {}),
      ...(params.q
        ? {
            OR: [
              { name: { contains: params.q, mode: "insensitive" } },
              { slug: { contains: params.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const orderBy = resolveOrder(
      params,
      { name: "name", partCount: "partCount", slug: "slug" },
      { name: "asc" },
    ) as Prisma.CategoryOrderByWithRelationInput;

    const [total, items] = await Promise.all([
      prisma.category.count({ where }),
      prisma.category.findMany({ where, orderBy, skip, take: limit }),
    ]);

    return { items: items.map(serializeCategory), meta: { page, limit, total } };
  },

  async get(_actor, websiteId, id) {
    const category = await prisma.category.findFirst({ where: { id, websiteId } });
    if (!category) throw new ApiError(404, "NOT_FOUND");
    return serializeCategory(category);
  },

  async create(actor, websiteId, raw) {
    const input = raw as unknown as CategoryInput;
    const category = await prisma.category.create({
      data: {
        websiteId,
        name: input.name.trim(),
        slug: input.slug?.trim() || slugify(input.name),
        group: blankToNull(input.group),
        description: blankToNull(input.description),
        partCount: input.partCount ?? 0,
        image: blankToNull(input.image) ?? blankToNull(input.imageUrl),
        imagePublicId: blankToNull(input.imagePublicId),
        icon: blankToNull(input.icon),
        features: input.features ?? [],
      },
    });

    await audit({
      actorId: actor.id,
      action: "category.create",
      entity: "Category",
      entityId: category.id,
      meta: { websiteId },
    });

    return serializeCategory(category);
  },

  async update(actor, websiteId, id, raw) {
    const existing = await prisma.category.findFirst({
      where: { id, websiteId },
      select: { id: true, imagePublicId: true },
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND");

    const input = raw as unknown as Partial<CategoryInput>;
    const category = await prisma.category.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.slug !== undefined ? { slug: input.slug.trim() } : {}),
        ...(input.group !== undefined ? { group: blankToNull(input.group) } : {}),
        ...(input.description !== undefined ? { description: blankToNull(input.description) } : {}),
        ...(input.partCount !== undefined ? { partCount: input.partCount } : {}),
        ...(input.image !== undefined || input.imageUrl !== undefined
          ? { image: blankToNull(input.image) ?? blankToNull(input.imageUrl) }
          : {}),
        ...(input.imagePublicId !== undefined
          ? { imagePublicId: blankToNull(input.imagePublicId) }
          : {}),
        ...(input.icon !== undefined ? { icon: blankToNull(input.icon) } : {}),
        ...(input.features !== undefined ? { features: input.features } : {}),
      },
    });

    if (
      input.imagePublicId !== undefined &&
      existing.imagePublicId &&
      existing.imagePublicId !== input.imagePublicId
    ) {
      await destroyAsset(existing.imagePublicId, "categories");
    }

    await audit({
      actorId: actor.id,
      action: "category.update",
      entity: "Category",
      entityId: id,
      meta: { websiteId, fields: Object.keys(raw) },
    });

    return serializeCategory(category);
  },

  async remove(actor, websiteId, id) {
    const category = await prisma.category.findFirst({
      where: { id, websiteId },
      select: { id: true, imagePublicId: true },
    });
    if (!category) throw new ApiError(404, "NOT_FOUND");

    const products = await prisma.product.count({ where: { categoryId: id } });
    if (products > 0)
      throw new ApiError(
        409,
        "CATEGORY_IN_USE",
        [{ products }],
        `This category is used by ${products} product${products === 1 ? "" : "s"}. Move or delete them first.`,
      );

    await prisma.category.delete({ where: { id } });
    if (category.imagePublicId) await destroyAsset(category.imagePublicId, "categories");

    await audit({
      actorId: actor.id,
      action: "category.delete",
      entity: "Category",
      entityId: id,
      meta: { websiteId },
    });

    return { ok: true } as const;
  },
};

/* ---------------------------------- Blogs ---------------------------------- */

interface BlogInput {
  title: string;
  slug?: string;
  excerpt?: string | null;
  content: string;
  coverUrl?: string | null;
  coverPublicId?: string | null;
  status?: PublishState;
  publishedAt?: string | null;
}

const blogs: ResourceDefinition = {
  listRules: blogListRules,
  createRules: blogCreateRules,
  updateRules: blogUpdateRules,

  async list(_actor, websiteId, params) {
    const { page, limit, skip } = pagination(params);
    const where: Prisma.BlogWhereInput = {
      websiteId,
      ...(params.status ? { status: params.status as PublishState } : {}),
      ...(params.q
        ? {
            OR: [
              { title: { contains: params.q, mode: "insensitive" } },
              { slug: { contains: params.q, mode: "insensitive" } },
              { excerpt: { contains: params.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const orderBy = resolveOrder(
      params,
      { title: "title", updatedAt: "updatedAt", publishedAt: "publishedAt" },
      { updatedAt: "desc" },
    ) as Prisma.BlogOrderByWithRelationInput;

    const [total, items] = await Promise.all([
      prisma.blog.count({ where }),
      prisma.blog.findMany({ where, orderBy, skip, take: limit }),
    ]);

    return { items: items.map(serializeBlog), meta: { page, limit, total } };
  },

  async get(_actor, websiteId, id) {
    const blog = await prisma.blog.findFirst({ where: { id, websiteId } });
    if (!blog) throw new ApiError(404, "NOT_FOUND");
    return serializeBlog(blog);
  },

  async create(actor, websiteId, raw) {
    const input = raw as unknown as BlogInput;
    const status = input.status ?? "DRAFT";
    const blog = await prisma.blog.create({
      data: {
        websiteId,
        title: input.title.trim(),
        slug: input.slug?.trim() || slugify(input.title),
        excerpt: blankToNull(input.excerpt),
        content: sanitizeBlogHtml(input.content),
        coverUrl: blankToNull(input.coverUrl),
        coverPublicId: blankToNull(input.coverPublicId),
        status,
        publishedAt:
          input.publishedAt !== undefined && input.publishedAt !== null
            ? new Date(input.publishedAt)
            : status === "PUBLISHED"
              ? new Date()
              : null,
      },
    });

    await audit({
      actorId: actor.id,
      action: "blog.create",
      entity: "Blog",
      entityId: blog.id,
      meta: { websiteId },
    });

    return serializeBlog(blog);
  },

  async update(actor, websiteId, id, raw) {
    const existing = await prisma.blog.findFirst({
      where: { id, websiteId },
      select: { id: true, coverPublicId: true, publishedAt: true, status: true },
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND");

    const input = raw as unknown as Partial<BlogInput>;
    const status = input.status ?? existing.status;
    let publishedAt = existing.publishedAt;
    if (input.publishedAt !== undefined) {
      publishedAt = input.publishedAt ? new Date(input.publishedAt) : null;
    } else if (status === "PUBLISHED" && !publishedAt) {
      publishedAt = new Date();
    } else if (status === "DRAFT") {
      publishedAt = null;
    }

    const blog = await prisma.blog.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.slug !== undefined ? { slug: input.slug.trim() } : {}),
        ...(input.excerpt !== undefined ? { excerpt: blankToNull(input.excerpt) } : {}),
        ...(input.content !== undefined ? { content: sanitizeBlogHtml(input.content) } : {}),
        ...(input.coverUrl !== undefined ? { coverUrl: blankToNull(input.coverUrl) } : {}),
        ...(input.coverPublicId !== undefined
          ? { coverPublicId: blankToNull(input.coverPublicId) }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        publishedAt,
      },
    });

    if (
      input.coverPublicId !== undefined &&
      existing.coverPublicId &&
      existing.coverPublicId !== input.coverPublicId
    ) {
      await destroyAsset(existing.coverPublicId, "blogs");
    }

    await audit({
      actorId: actor.id,
      action: "blog.update",
      entity: "Blog",
      entityId: id,
      meta: { websiteId, fields: Object.keys(raw) },
    });

    return serializeBlog(blog);
  },

  async remove(actor, websiteId, id) {
    const blog = await prisma.blog.findFirst({
      where: { id, websiteId },
      select: { id: true, coverPublicId: true },
    });
    if (!blog) throw new ApiError(404, "NOT_FOUND");

    await prisma.blog.delete({ where: { id } });
    if (blog.coverPublicId) await destroyAsset(blog.coverPublicId, "blogs");

    await audit({
      actorId: actor.id,
      action: "blog.delete",
      entity: "Blog",
      entityId: id,
      meta: { websiteId },
    });

    return { ok: true } as const;
  },
};

/* ---------------------------------- Pages ---------------------------------- */

interface PageInput {
  path: string;
  title: string;
  description?: string | null;
  ogImage?: string | null;
}

const pages: ResourceDefinition = {
  listRules: pageListRules,
  createRules: pageCreateRules,
  updateRules: pageUpdateRules,

  async list(_actor, websiteId, params) {
    const { page, limit, skip } = pagination(params);
    const where: Prisma.PageMetaWhereInput = {
      websiteId,
      ...(params.q
        ? {
            OR: [
              { path: { contains: params.q, mode: "insensitive" } },
              { title: { contains: params.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.pageMeta.count({ where }),
      prisma.pageMeta.findMany({ where, orderBy: { path: "asc" }, skip, take: limit }),
    ]);

    return { items: items.map(serializePage), meta: { page, limit, total } };
  },

  async get(_actor, websiteId, id) {
    const page = await prisma.pageMeta.findFirst({ where: { id, websiteId } });
    if (!page) throw new ApiError(404, "NOT_FOUND");
    return serializePage(page);
  },

  async create(actor, websiteId, raw) {
    const input = raw as unknown as PageInput;
    const page = await prisma.pageMeta.create({
      data: {
        websiteId,
        path: input.path.trim(),
        title: input.title.trim(),
        description: blankToNull(input.description),
        ogImage: blankToNull(input.ogImage),
      },
    });

    await audit({
      actorId: actor.id,
      action: "page.create",
      entity: "PageMeta",
      entityId: page.id,
      meta: { websiteId },
    });

    return serializePage(page);
  },

  async update(actor, websiteId, id, raw) {
    const existing = await prisma.pageMeta.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND");

    const input = raw as unknown as Partial<PageInput>;
    const page = await prisma.pageMeta.update({
      where: { id },
      data: {
        ...(input.path !== undefined ? { path: input.path.trim() } : {}),
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: blankToNull(input.description) } : {}),
        ...(input.ogImage !== undefined ? { ogImage: blankToNull(input.ogImage) } : {}),
      },
    });

    await audit({
      actorId: actor.id,
      action: "page.update",
      entity: "PageMeta",
      entityId: id,
      meta: { websiteId, fields: Object.keys(raw) },
    });

    return serializePage(page);
  },

  async remove(actor, websiteId, id) {
    const page = await prisma.pageMeta.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!page) throw new ApiError(404, "NOT_FOUND");

    await prisma.pageMeta.delete({ where: { id } });
    await audit({
      actorId: actor.id,
      action: "page.delete",
      entity: "PageMeta",
      entityId: id,
      meta: { websiteId },
    });

    return { ok: true } as const;
  },
};

/* --------------------------------- Socials --------------------------------- */

interface SocialInput {
  platform: string;
  url: string;
}

const socials: ResourceDefinition = {
  listRules: socialListRules,
  createRules: socialCreateRules,
  updateRules: socialUpdateRules,

  async list(_actor, websiteId, params) {
    const { page, limit, skip } = pagination(params);
    const [total, items] = await Promise.all([
      prisma.socialAccount.count({ where: { websiteId } }),
      prisma.socialAccount.findMany({
        where: { websiteId },
        orderBy: { platform: "asc" },
        skip,
        take: limit,
      }),
    ]);
    return { items: items.map(serializeSocial), meta: { page, limit, total } };
  },

  async get(_actor, websiteId, id) {
    const social = await prisma.socialAccount.findFirst({ where: { id, websiteId } });
    if (!social) throw new ApiError(404, "NOT_FOUND");
    return serializeSocial(social);
  },

  async create(actor, websiteId, raw) {
    const input = raw as unknown as SocialInput;
    const social = await prisma.socialAccount.create({
      data: { websiteId, platform: input.platform.trim(), url: input.url.trim() },
    });
    await audit({
      actorId: actor.id,
      action: "social.create",
      entity: "SocialAccount",
      entityId: social.id,
      meta: { websiteId },
    });
    return serializeSocial(social);
  },

  async update(actor, websiteId, id, raw) {
    const existing = await prisma.socialAccount.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND");

    const input = raw as unknown as Partial<SocialInput>;
    const social = await prisma.socialAccount.update({
      where: { id },
      data: {
        ...(input.platform !== undefined ? { platform: input.platform.trim() } : {}),
        ...(input.url !== undefined ? { url: input.url.trim() } : {}),
      },
    });
    await audit({
      actorId: actor.id,
      action: "social.update",
      entity: "SocialAccount",
      entityId: id,
      meta: { websiteId },
    });
    return serializeSocial(social);
  },

  async remove(actor, websiteId, id) {
    const social = await prisma.socialAccount.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!social) throw new ApiError(404, "NOT_FOUND");
    await prisma.socialAccount.delete({ where: { id } });
    await audit({
      actorId: actor.id,
      action: "social.delete",
      entity: "SocialAccount",
      entityId: id,
      meta: { websiteId },
    });
    return { ok: true } as const;
  },
};

/* -------------------------------- Contacts --------------------------------- */

interface ContactInput {
  type: "EMAIL" | "PHONE";
  label?: string | null;
  value: string;
}

const contacts: ResourceDefinition = {
  listRules: contactListRules,
  createRules: contactCreateRules,
  updateRules: contactUpdateRules,

  async list(_actor, websiteId, params) {
    const { page, limit, skip } = pagination(params);
    const [total, items] = await Promise.all([
      prisma.contactPoint.count({ where: { websiteId } }),
      prisma.contactPoint.findMany({
        where: { websiteId },
        orderBy: [{ type: "asc" }, { id: "asc" }],
        skip,
        take: limit,
      }),
    ]);
    return { items: items.map(serializeContact), meta: { page, limit, total } };
  },

  async get(_actor, websiteId, id) {
    const contact = await prisma.contactPoint.findFirst({ where: { id, websiteId } });
    if (!contact) throw new ApiError(404, "NOT_FOUND");
    return serializeContact(contact);
  },

  async create(actor, websiteId, raw) {
    const input = raw as unknown as ContactInput;
    const contact = await prisma.contactPoint.create({
      data: {
        websiteId,
        type: input.type,
        label: blankToNull(input.label),
        value: input.value.trim(),
      },
    });
    await audit({
      actorId: actor.id,
      action: "contact.create",
      entity: "ContactPoint",
      entityId: contact.id,
      meta: { websiteId },
    });
    return serializeContact(contact);
  },

  async update(actor, websiteId, id, raw) {
    const existing = await prisma.contactPoint.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND");

    const input = raw as unknown as Partial<ContactInput>;
    const contact = await prisma.contactPoint.update({
      where: { id },
      data: {
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.label !== undefined ? { label: blankToNull(input.label) } : {}),
        ...(input.value !== undefined ? { value: input.value.trim() } : {}),
      },
    });
    await audit({
      actorId: actor.id,
      action: "contact.update",
      entity: "ContactPoint",
      entityId: id,
      meta: { websiteId },
    });
    return serializeContact(contact);
  },

  async remove(actor, websiteId, id) {
    const contact = await prisma.contactPoint.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!contact) throw new ApiError(404, "NOT_FOUND");
    await prisma.contactPoint.delete({ where: { id } });
    await audit({
      actorId: actor.id,
      action: "contact.delete",
      entity: "ContactPoint",
      entityId: id,
      meta: { websiteId },
    });
    return { ok: true } as const;
  },
};

/* -------------------------------- Addresses -------------------------------- */

interface AddressInput {
  label?: string | null;
  line1: string;
  line2?: string | null;
  city: string;
  state?: string | null;
  postalCode?: string | null;
  country: string;
}

const addresses: ResourceDefinition = {
  listRules: addressListRules,
  createRules: addressCreateRules,
  updateRules: addressUpdateRules,

  async list(_actor, websiteId, params) {
    const { page, limit, skip } = pagination(params);
    const [total, items] = await Promise.all([
      prisma.address.count({ where: { websiteId } }),
      prisma.address.findMany({ where: { websiteId }, orderBy: { id: "asc" }, skip, take: limit }),
    ]);
    return { items: items.map(serializeAddress), meta: { page, limit, total } };
  },

  async get(_actor, websiteId, id) {
    const address = await prisma.address.findFirst({ where: { id, websiteId } });
    if (!address) throw new ApiError(404, "NOT_FOUND");
    return serializeAddress(address);
  },

  async create(actor, websiteId, raw) {
    const input = raw as unknown as AddressInput;
    const address = await prisma.address.create({
      data: {
        websiteId,
        label: blankToNull(input.label),
        line1: input.line1.trim(),
        line2: blankToNull(input.line2),
        city: input.city.trim(),
        state: blankToNull(input.state),
        postalCode: blankToNull(input.postalCode),
        country: input.country.trim(),
      },
    });
    await audit({
      actorId: actor.id,
      action: "address.create",
      entity: "Address",
      entityId: address.id,
      meta: { websiteId },
    });
    return serializeAddress(address);
  },

  async update(actor, websiteId, id, raw) {
    const existing = await prisma.address.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND");

    const input = raw as unknown as Partial<AddressInput>;
    const address = await prisma.address.update({
      where: { id },
      data: {
        ...(input.label !== undefined ? { label: blankToNull(input.label) } : {}),
        ...(input.line1 !== undefined ? { line1: input.line1.trim() } : {}),
        ...(input.line2 !== undefined ? { line2: blankToNull(input.line2) } : {}),
        ...(input.city !== undefined ? { city: input.city.trim() } : {}),
        ...(input.state !== undefined ? { state: blankToNull(input.state) } : {}),
        ...(input.postalCode !== undefined ? { postalCode: blankToNull(input.postalCode) } : {}),
        ...(input.country !== undefined ? { country: input.country.trim() } : {}),
      },
    });
    await audit({
      actorId: actor.id,
      action: "address.update",
      entity: "Address",
      entityId: id,
      meta: { websiteId },
    });
    return serializeAddress(address);
  },

  async remove(actor, websiteId, id) {
    const address = await prisma.address.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!address) throw new ApiError(404, "NOT_FOUND");
    await prisma.address.delete({ where: { id } });
    await audit({
      actorId: actor.id,
      action: "address.delete",
      entity: "Address",
      entityId: id,
      meta: { websiteId },
    });
    return { ok: true } as const;
  },
};

/* -------------------------------- Mailboxes -------------------------------- */

interface MailboxInput {
  address: string;
  department: "SALES" | "PURCHASE";
}

const mailboxes: ResourceDefinition = {
  listRules: mailboxListRules,
  createRules: mailboxCreateRules,
  updateRules: mailboxUpdateRules,

  async list(_actor, websiteId, params) {
    const { page, limit, skip } = pagination(params);
    const [total, items] = await Promise.all([
      prisma.mailbox.count({ where: { websiteId } }),
      prisma.mailbox.findMany({
        where: { websiteId },
        orderBy: { address: "asc" },
        skip,
        take: limit,
      }),
    ]);
    return { items: items.map(serializeMailbox), meta: { page, limit, total } };
  },

  async get(_actor, websiteId, id) {
    const mailbox = await prisma.mailbox.findFirst({ where: { id, websiteId } });
    if (!mailbox) throw new ApiError(404, "NOT_FOUND");
    return serializeMailbox(mailbox);
  },

  async create(actor, websiteId, raw) {
    const input = raw as unknown as MailboxInput;
    const mailbox = await prisma.mailbox.create({
      data: {
        websiteId,
        address: input.address.trim().toLowerCase(),
        department: input.department,
      },
    });
    await audit({
      actorId: actor.id,
      action: "mailbox.create",
      entity: "Mailbox",
      entityId: mailbox.id,
      meta: { websiteId },
    });
    return serializeMailbox(mailbox);
  },

  async update(actor, websiteId, id, raw) {
    const existing = await prisma.mailbox.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND");

    const input = raw as unknown as Partial<MailboxInput>;
    const mailbox = await prisma.mailbox.update({
      where: { id },
      data: {
        ...(input.address !== undefined ? { address: input.address.trim().toLowerCase() } : {}),
        ...(input.department !== undefined ? { department: input.department } : {}),
      },
    });
    await audit({
      actorId: actor.id,
      action: "mailbox.update",
      entity: "Mailbox",
      entityId: id,
      meta: { websiteId },
    });
    return serializeMailbox(mailbox);
  },

  async remove(actor, websiteId, id) {
    const mailbox = await prisma.mailbox.findFirst({
      where: { id, websiteId },
      select: { id: true },
    });
    if (!mailbox) throw new ApiError(404, "NOT_FOUND");
    await prisma.mailbox.delete({ where: { id } });
    await audit({
      actorId: actor.id,
      action: "mailbox.delete",
      entity: "Mailbox",
      entityId: id,
      meta: { websiteId },
    });
    return { ok: true } as const;
  },
};

/** Lists products across every website for the standalone catalogue screen. */
export async function listAllProducts(actor: SessionUser, params: ResourceListParams) {
  requireCms(actor);
  const { page, limit, skip } = pagination(params);
  const where: Prisma.ProductWhereInput = {
    ...(params.websiteId ? { websiteId: String(params.websiteId) } : {}),
    ...(params.categoryId ? { categoryId: String(params.categoryId) } : {}),
    ...(params.brandId ? { brandId: String(params.brandId) } : {}),
    ...(params.q
      ? {
          OR: [
            { partNumber: { contains: String(params.q), mode: "insensitive" } },
            { description: { contains: String(params.q), mode: "insensitive" } },
            { displayTitle: { contains: String(params.q), mode: "insensitive" } },
            { nsn: { contains: String(params.q), mode: "insensitive" } },
            { keywords: { contains: String(params.q), mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: [{ website: { domain: "asc" } }, { partNumber: "asc" }],
      skip,
      take: limit,
    }),
  ]);

  return { items: items.map(serializeProduct), meta: { page, limit, total } };
}

/** Lists categories across all websites for the standalone CMS and pickers. */
export async function listAllCategories(actor: SessionUser, params: ResourceListParams) {
  requireCms(actor);
  const { page, limit, skip } = pagination(params);
  const where: Prisma.CategoryWhereInput = {
    ...(params.websiteId ? { websiteId: String(params.websiteId) } : {}),
    ...(params.q
      ? {
          OR: [
            { name: { contains: String(params.q), mode: "insensitive" } },
            { slug: { contains: String(params.q), mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.category.count({ where }),
    prisma.category.findMany({
      where,
      orderBy: [{ website: { domain: "asc" } }, { name: "asc" }],
      skip,
      take: limit,
    }),
  ]);

  return { items: items.map(serializeCategory), meta: { page, limit, total } };
}

async function websiteOfProduct(id: string): Promise<string> {
  const row = await prisma.product.findUnique({ where: { id }, select: { websiteId: true } });
  if (!row) throw new ApiError(404, "NOT_FOUND");
  return row.websiteId;
}

async function websiteOfCategory(id: string): Promise<string> {
  const row = await prisma.category.findUnique({ where: { id }, select: { websiteId: true } });
  if (!row) throw new ApiError(404, "NOT_FOUND");
  return row.websiteId;
}

/** Standalone product CRUD: resolves the owning website from either input or record. */
export async function getProductById(actor: SessionUser, id: string) {
  requireCms(actor);
  const product = await prisma.product.findUnique({ where: { id }, include: productInclude });
  if (!product) throw new ApiError(404, "NOT_FOUND");
  return serializeProduct(product);
}

export async function createProduct(actor: SessionUser, input: Record<string, unknown>) {
  requireCms(actor);
  const websiteId = String(input.websiteId ?? "").trim();
  if (!websiteId) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "websiteId", message: "Choose a website" },
    ]);
  }
  await requireWebsite(websiteId);
  return getResource("products").create(actor, websiteId, input);
}

export async function updateProductById(
  actor: SessionUser,
  id: string,
  input: Record<string, unknown>,
) {
  requireCms(actor);
  const websiteId = await websiteOfProduct(id);
  if (input.websiteId !== undefined && String(input.websiteId) !== websiteId) {
    const targetWebsiteId = String(input.websiteId);
    await requireWebsite(targetWebsiteId);
    await prisma.product.update({ where: { id }, data: { websiteId: targetWebsiteId } });
    return getResource("products").update(actor, targetWebsiteId, id, input);
  }
  return getResource("products").update(actor, websiteId, id, input);
}

export async function deleteProductById(actor: SessionUser, id: string) {
  requireCms(actor);
  const websiteId = await websiteOfProduct(id);
  return getResource("products").remove(actor, websiteId, id);
}

export async function getCategoryById(actor: SessionUser, id: string) {
  requireCms(actor);
  const category = await prisma.category.findUnique({ where: { id } });
  if (!category) throw new ApiError(404, "NOT_FOUND");
  return serializeCategory(category);
}

export async function createCategory(actor: SessionUser, input: Record<string, unknown>) {
  requireCms(actor);
  const websiteId = String(input.websiteId ?? "").trim();
  if (!websiteId) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "websiteId", message: "Choose a website" },
    ]);
  }
  await requireWebsite(websiteId);
  return getResource("categories").create(actor, websiteId, input);
}

export async function updateCategoryById(
  actor: SessionUser,
  id: string,
  input: Record<string, unknown>,
) {
  requireCms(actor);
  const websiteId = await websiteOfCategory(id);
  return getResource("categories").update(actor, websiteId, id, input);
}

export async function deleteCategoryById(actor: SessionUser, id: string) {
  requireCms(actor);
  const websiteId = await websiteOfCategory(id);
  return getResource("categories").remove(actor, websiteId, id);
}

const REGISTRY: Record<ResourceName, ResourceDefinition> = {
  products,
  categories,
  blogs,
  pages,
  socials,
  contacts,
  addresses,
  mailboxes,
};

export function isResourceName(value: string): value is ResourceName {
  return (RESOURCE_NAMES as readonly string[]).includes(value);
}

export function getResource(name: ResourceName): ResourceDefinition {
  const definition = REGISTRY[name];

  // Every CMS resource is gated once here so no individual handler can forget.
  return {
    listRules: definition.listRules,
    createRules: definition.createRules,
    updateRules: definition.updateRules,
    list(actor, websiteId, params) {
      requireCms(actor);
      return definition.list(actor, websiteId, params);
    },
    get(actor, websiteId, id) {
      requireCms(actor);
      return definition.get(actor, websiteId, id);
    },
    create(actor, websiteId, input) {
      requireCms(actor);
      return definition.create(actor, websiteId, input);
    },
    update(actor, websiteId, id, input) {
      requireCms(actor);
      return definition.update(actor, websiteId, id, input);
    },
    remove(actor, websiteId, id) {
      requireCms(actor);
      return definition.remove(actor, websiteId, id);
    },
  };
}
