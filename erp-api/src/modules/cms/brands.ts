import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { blankToNull, slugify } from "@/lib/values";
import { requireCms } from "./policy";
import { brandInclude, serializeBrand } from "./serializer";
import type { ListParams } from "./websites";

function pagination(params: ListParams) {
  const page = params.page && params.page > 0 ? params.page : 1;
  const limit = params.limit ? Math.min(Math.max(params.limit, 1), 100) : 20;
  return { page, limit, skip: (page - 1) * limit };
}

export async function listBrands(actor: SessionUser, params: ListParams) {
  requireCms(actor);
  const { page, limit, skip } = pagination(params);

  const where: Prisma.BrandWhereInput = params.q
    ? {
        OR: [
          { name: { contains: params.q, mode: "insensitive" } },
          { slug: { contains: params.q, mode: "insensitive" } },
          { group: { contains: params.q, mode: "insensitive" } },
        ],
      }
    : {};

  const [total, brands] = await Promise.all([
    prisma.brand.count({ where }),
    prisma.brand.findMany({
      where,
      include: brandInclude,
      orderBy: { name: "asc" },
      skip,
      take: limit,
    }),
  ]);

  return { items: brands.map(serializeBrand), meta: { page, limit, total } };
}

export async function getBrand(actor: SessionUser, id: string) {
  requireCms(actor);
  const brand = await prisma.brand.findUnique({ where: { id }, include: brandInclude });
  if (!brand) throw new ApiError(404, "NOT_FOUND");
  return serializeBrand(brand);
}

export interface BrandInput {
  name: string;
  slug?: string;
  group?: string | null;
  description?: string | null;
  categories?: string[];
  aliases?: string[];
  websiteIds?: string[];
}

async function assertWebsites(websiteIds: string[]) {
  if (websiteIds.length === 0) return;
  const found = await prisma.website.count({ where: { id: { in: websiteIds } } });
  if (found !== new Set(websiteIds).size) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "websiteIds", message: "One or more websites do not exist" },
    ]);
  }
}

export async function createBrand(actor: SessionUser, input: BrandInput) {
  requireCms(actor);
  const websiteIds = [...new Set(input.websiteIds ?? [])];
  await assertWebsites(websiteIds);

  const brand = await prisma.brand.create({
    data: {
      name: input.name.trim(),
      slug: input.slug?.trim() || slugify(input.name),
      group: blankToNull(input.group),
      description: blankToNull(input.description),
      categories: input.categories ?? [],
      aliases: input.aliases ?? [],
      websites: {
        create: websiteIds.map((websiteId) => ({ websiteId, count: 0 })),
      },
    },
    include: brandInclude,
  });

  await audit({
    actorId: actor.id,
    action: "brand.create",
    entity: "Brand",
    entityId: brand.id,
  });

  return serializeBrand(brand);
}

export async function updateBrand(actor: SessionUser, id: string, input: Partial<BrandInput>) {
  requireCms(actor);
  const existing = await prisma.brand.findUnique({
    where: { id },
    select: { id: true, websites: { select: { websiteId: true, count: true } } },
  });
  if (!existing) throw new ApiError(404, "NOT_FOUND");

  const websiteIds = input.websiteIds !== undefined ? [...new Set(input.websiteIds)] : undefined;
  if (websiteIds) await assertWebsites(websiteIds);

  const brand = await prisma.$transaction(async (tx) => {
    if (websiteIds) {
      const current = new Map(existing.websites.map((link) => [link.websiteId, link.count]));
      await tx.brandWebsite.deleteMany({ where: { brandId: id } });
      await tx.brandWebsite.createMany({
        data: websiteIds.map((websiteId) => ({
          brandId: id,
          websiteId,
          count: current.get(websiteId) ?? 0,
        })),
      });
    }

    return tx.brand.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.slug !== undefined ? { slug: input.slug.trim() } : {}),
        ...(input.group !== undefined ? { group: blankToNull(input.group) } : {}),
        ...(input.description !== undefined ? { description: blankToNull(input.description) } : {}),
        ...(input.categories !== undefined ? { categories: input.categories } : {}),
        ...(input.aliases !== undefined ? { aliases: input.aliases } : {}),
      },
      include: brandInclude,
    });
  });

  await audit({
    actorId: actor.id,
    action: "brand.update",
    entity: "Brand",
    entityId: id,
    meta: { fields: Object.keys(input) },
  });

  return serializeBrand(brand);
}

export async function deleteBrand(actor: SessionUser, id: string) {
  requireCms(actor);
  const existing = await prisma.brand.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new ApiError(404, "NOT_FOUND");

  const products = await prisma.product.count({ where: { brandId: id } });
  if (products > 0)
    throw new ApiError(
      409,
      "BRAND_IN_USE",
      [{ products }],
      `This brand is used by ${products} product${products === 1 ? "" : "s"}. Remove it from them first.`,
    );

  await prisma.brand.delete({ where: { id } });

  await audit({
    actorId: actor.id,
    action: "brand.delete",
    entity: "Brand",
    entityId: id,
  });

  return { ok: true } as const;
}
