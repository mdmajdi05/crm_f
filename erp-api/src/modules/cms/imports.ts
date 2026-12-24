import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { blankToNull, parseCount, parseMoney, slugify } from "@/lib/values";
import { requireCms } from "./policy";
import { requireWebsite } from "./websites";

export const IMPORT_LIMIT = 500;

export interface ImportFailure {
  index: number;
  message: string;
}

export interface ImportResult {
  saved: number;
  failed: ImportFailure[];
}

export function assertImportSize(rows: unknown): asserts rows is unknown[] {
  if (!Array.isArray(rows)) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      [{ field: "body", message: "Send a JSON array of rows" }],
      "Send a JSON array of rows",
    );
  }
  if (rows.length === 0 || rows.length > IMPORT_LIMIT) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      [{ field: "body", message: `Import between 1 and ${IMPORT_LIMIT} rows per request` }],
      `Import between 1 and ${IMPORT_LIMIT} rows per request`,
    );
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Row must be an object");
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return undefined;
}

function asRequired(value: unknown, field: string): string {
  const text = asString(value)?.trim();
  if (!text) throw new Error(`${field} is required`);
  return text;
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => asString(item)?.trim())
      .filter((item): item is string => Boolean(item));
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function asJsonRecord(value: unknown): Prisma.InputJsonValue | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Prisma.InputJsonValue;
  }
  return undefined;
}

/* --------------------------------- Products -------------------------------- */

interface ProductLookups {
  categoriesBySlug: Map<string, string>;
  categoriesByName: Map<string, string>;
  brandsBySlug: Map<string, string>;
  brandsByName: Map<string, string>;
}

async function loadLookups(websiteId: string): Promise<ProductLookups> {
  const [categories, brands] = await Promise.all([
    prisma.category.findMany({
      where: { websiteId },
      select: { id: true, slug: true, name: true },
    }),
    prisma.brand.findMany({ select: { id: true, slug: true, name: true } }),
  ]);

  return {
    categoriesBySlug: new Map(
      categories.map((category) => [category.slug.toLowerCase(), category.id]),
    ),
    categoriesByName: new Map(
      categories.map((category) => [category.name.toLowerCase(), category.id]),
    ),
    brandsBySlug: new Map(brands.map((brand) => [brand.slug.toLowerCase(), brand.id])),
    brandsByName: new Map(brands.map((brand) => [brand.name.toLowerCase(), brand.id])),
  };
}

function resolveReference(
  maps: { bySlug: Map<string, string>; byName: Map<string, string> },
  value: string | undefined,
  field: string,
): string | null {
  if (!value) return null;
  const key = value.trim().toLowerCase();
  const id = maps.bySlug.get(key) ?? maps.byName.get(key);
  if (!id) throw new Error(`Unknown ${field}: ${value}`);
  return id;
}

export async function importProducts(
  actor: SessionUser,
  websiteId: string,
  rows: unknown[],
): Promise<ImportResult> {
  requireCms(actor);
  await requireWebsite(websiteId);
  assertImportSize(rows);

  const lookups = await loadLookups(websiteId);
  const failed: ImportFailure[] = [];
  let saved = 0;

  for (const [index, value] of rows.entries()) {
    try {
      const row = asRecord(value);
      const partNumber = asRequired(row.partNumber, "partNumber");
      const description = asRequired(row.description, "description");
      const slug = blankToNull(asString(row.slug)) ?? slugify(partNumber);

      const category = resolveReference(
        { bySlug: lookups.categoriesBySlug, byName: lookups.categoriesByName },
        asString(row.categorySlug) ?? asString(row.category),
        "category",
      );
      const brand = resolveReference(
        { bySlug: lookups.brandsBySlug, byName: lookups.brandsByName },
        asString(row.brandSlug) ?? asString(row.brand),
        "brand",
      );

      const data = {
        websiteId,
        categoryId: category,
        brandId: brand,
        partNumber,
        description,
        nsn: blankToNull(asString(row.nsn)),
        cage: blankToNull(asString(row.cage)),
        shortDescription: blankToNull(asString(row.shortDescription)),
        recordDescription: blankToNull(asString(row.recordDescription)),
        displayTitle: blankToNull(asString(row.displayTitle)) ?? blankToNull(asString(row.name)),
        fsg: blankToNull(asString(row.fsg)),
        fsc: blankToNull(asString(row.fsc)),
        type: blankToNull(asString(row.type)),
        typeSlug:
          blankToNull(asString(row.typeSlug)) ??
          (asString(row.type) ? slugify(asString(row.type) as string) : null),
        manufacturer: blankToNull(asString(row.manufacturer)),
        condition: blankToNull(asString(row.condition)),
        stockStatus: blankToNull(asString(row.stockStatus)),
        keywords: blankToNull(asString(row.keywords)),
        currency: (asString(row.currency) ?? "USD").toUpperCase(),
        quantityAvailable: parseCount(
          (row.quantityAvailable ?? row.stock) as string | number | undefined,
        ),
        unitPrice: parseMoney((row.unitPrice ?? row.price) as string | number | undefined),
        crossReferences: asStringArray(row.crossReferences),
        tags: asStringArray(row.tags),
        aliases: asStringArray(row.aliases),
        specifications: asJsonRecord(row.specifications),
        datasheetUrl: blankToNull(asString(row.datasheetUrl)),
        datasheetPublicId: blankToNull(asString(row.datasheetPublicId)),
        imageUrl: blankToNull(asString(row.imageUrl)),
        imagePublicId: blankToNull(asString(row.imagePublicId)),
      };

      const importedId = blankToNull(asString(row.id));

      await prisma.product.upsert({
        where: { websiteId_slug: { websiteId, slug } },
        create: { ...data, slug, ...(importedId ? { id: importedId } : {}) },
        update: data,
      });

      saved += 1;
    } catch (error) {
      failed.push({
        index,
        message: error instanceof Error ? error.message : "Row could not be imported",
      });
    }
  }

  await audit({
    actorId: actor.id,
    action: "product.import",
    entity: "Product",
    entityId: null,
    meta: { websiteId, saved, failed: failed.length },
  });

  return { saved, failed };
}

/* -------------------------------- Categories ------------------------------- */

export async function importCategories(
  actor: SessionUser,
  websiteId: string,
  rows: unknown[],
): Promise<ImportResult> {
  requireCms(actor);
  await requireWebsite(websiteId);
  assertImportSize(rows);

  const failed: ImportFailure[] = [];
  let saved = 0;

  for (const [index, value] of rows.entries()) {
    try {
      const row = asRecord(value);
      const name = asRequired(row.name, "name");
      const slug = blankToNull(asString(row.slug)) ?? slugify(name);

      const data = {
        name,
        group: blankToNull(asString(row.group)),
        description: blankToNull(asString(row.description)),
        partCount: parseCount(row.partCount as string | number | undefined),
        image: blankToNull(asString(row.image)) ?? blankToNull(asString(row.imageUrl)),
        imagePublicId: blankToNull(asString(row.imagePublicId)),
        icon: blankToNull(asString(row.icon)),
        features: asStringArray(row.features),
      };

      await prisma.category.upsert({
        where: { websiteId_slug: { websiteId, slug } },
        create: { websiteId, slug, ...data },
        update: data,
      });

      saved += 1;
    } catch (error) {
      failed.push({
        index,
        message: error instanceof Error ? error.message : "Row could not be imported",
      });
    }
  }

  await audit({
    actorId: actor.id,
    action: "category.import",
    entity: "Category",
    entityId: null,
    meta: { websiteId, saved, failed: failed.length },
  });

  return { saved, failed };
}

/* ---------------------------------- Brands --------------------------------- */

export interface BrandImportPayload {
  brands: unknown[];
  appMap: Record<string, string>;
}

export function readBrandImportPayload(body: unknown): BrandImportPayload {
  const record = asRecord(body);
  const brands = record.brands ?? record.items ?? record.rows;
  assertImportSize(brands);

  const rawMap = record.appMap;
  const appMap: Record<string, string> = {};
  if (rawMap && typeof rawMap === "object" && !Array.isArray(rawMap)) {
    for (const [key, value] of Object.entries(rawMap as Record<string, unknown>)) {
      const target = asString(value)?.trim();
      if (target) appMap[key] = target;
    }
  }

  return { brands, appMap };
}

async function resolveWebsites(
  values: { key?: string; domain?: string }[],
  appMap: Record<string, string>,
): Promise<Map<string, number>> {
  const resolved = new Map<string, number>();
  const websites = await prisma.website.findMany({ select: { id: true, domain: true } });

  const byId = new Map(websites.map((website) => [website.id, website]));
  const byDomain = new Map(websites.map((website) => [website.domain.toLowerCase(), website]));

  for (const value of values) {
    const raw = (value.domain ?? (value.key ? appMap[value.key] : undefined))?.trim();
    if (!raw) continue;

    const website =
      byId.get(raw) ??
      byDomain.get(raw.toLowerCase()) ??
      byDomain.get(raw.toLowerCase().replace(/^www\./, ""));
    if (!website) {
      throw new Error(`Unknown website: ${raw}`);
    }
    resolved.set(website.id, resolved.get(website.id) ?? 0);
  }

  return resolved;
}

export async function importBrands(
  actor: SessionUser,
  payload: BrandImportPayload,
): Promise<ImportResult> {
  requireCms(actor);

  const failed: ImportFailure[] = [];
  let saved = 0;

  for (const [index, value] of payload.brands.entries()) {
    try {
      const row = asRecord(value);
      const name = asRequired(row.name, "name");
      const slug = blankToNull(asString(row.slug)) ?? slugify(name);

      const appEntries: { key?: string; domain?: string }[] = [];
      for (const key of ["app1", "app2"]) {
        const appKey = asString(row[key]);
        if (appKey) appEntries.push({ key: appKey, domain: payload.appMap[appKey] });
      }

      if (Array.isArray(row.apps)) {
        for (const app of row.apps) {
          if (typeof app === "string") appEntries.push({ domain: app });
          else if (app && typeof app === "object") {
            const item = app as Record<string, unknown>;
            appEntries.push({
              key: asString(item.app),
              domain: asString(item.domain) ?? asString(item.website),
            });
          }
        }
      }

      const counts: Record<string, number> = {};
      const rawCounts = row.appCounts ?? row.counts;
      if (rawCounts && typeof rawCounts === "object" && !Array.isArray(rawCounts)) {
        for (const [domain, count] of Object.entries(rawCounts as Record<string, unknown>)) {
          counts[domain.toLowerCase()] = parseCount(count as string | number | undefined);
        }
      }

      const websiteCounts = await resolveWebsites(appEntries, payload.appMap);
      const singleCount = parseCount(row.count as string | number | undefined);

      const data = {
        name,
        slug,
        group: blankToNull(asString(row.group)),
        description: blankToNull(asString(row.description)),
        categories: asStringArray(row.categories),
        aliases: asStringArray(row.aliases),
      };

      const existing = await prisma.brand.findFirst({
        where: { OR: [{ name }, { slug }] },
        select: { id: true },
      });

      const brand = existing
        ? await prisma.brand.update({ where: { id: existing.id }, data })
        : await prisma.brand.create({ data });

      const websites = await prisma.website.findMany({
        where: { id: { in: [...websiteCounts.keys()] } },
        select: { id: true, domain: true },
      });

      for (const website of websites) {
        const count = counts[website.domain.toLowerCase()] ?? singleCount;
        await prisma.brandWebsite.upsert({
          where: { brandId_websiteId: { brandId: brand.id, websiteId: website.id } },
          create: { brandId: brand.id, websiteId: website.id, count },
          update: { count },
        });
      }

      saved += 1;
    } catch (error) {
      failed.push({
        index,
        message: error instanceof Error ? error.message : "Row could not be imported",
      });
    }
  }

  await audit({
    actorId: actor.id,
    action: "brand.import",
    entity: "Brand",
    entityId: null,
    meta: { saved, failed: failed.length },
  });

  return { saved, failed };
}
